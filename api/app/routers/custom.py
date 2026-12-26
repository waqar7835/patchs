import secrets
import uuid
from datetime import date
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.config import COUNTRIES, Settings, get_settings
from app.db import get_db
from app.deps import current_user
from app.models import CustomRequest, User
from app.services import emails, mailer, payments
from app.services.payments import StripeGateway, get_stripe
from app.services.site import get_site

router = APIRouter(tags=["custom"])

ALLOWED_EXT = {".png", ".jpg", ".jpeg", ".svg", ".ai", ".pdf"}
MAGIC = {
    ".png": (b"\x89PNG",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".pdf": (b"%PDF",),
    ".ai": (b"%PDF", b"%!PS"),
}


def request_out(r: CustomRequest) -> dict:
    return {
        "number": r.number,
        "status": r.status,
        "country": r.country,
        "currency": r.currency,
        "type": r.type,
        "width_mm": r.width_mm,
        "height_mm": r.height_mm,
        "colors": r.colors,
        "quantity": r.quantity,
        "needed_by": r.needed_by.isoformat() if r.needed_by else None,
        "notes": r.notes,
        "artwork_name": r.artwork_name,
        "quote_total": r.quote_total_minor,
        "quote_note": r.quote_note,
        "deposit": r.deposit_minor,
        "balance": r.balance_minor,
        "carrier": r.carrier,
        "tracking_number": r.tracking_number,
        "tracking_url": r.tracking_url,
        "created_at": r.created_at.isoformat(),
    }


def save_upload(file: UploadFile, settings: Settings) -> tuple[str, str]:
    name = file.filename or "artwork"
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(status_code=422, detail="Upload a PNG, JPG, SVG, AI or PDF file.")
    limit = settings.max_upload_mb * 1024 * 1024
    data = bytearray()
    while chunk := file.file.read(1024 * 1024):
        data.extend(chunk)
        if len(data) > limit:
            raise HTTPException(status_code=413, detail=f"File is larger than {settings.max_upload_mb} MB.")
    if not data:
        raise HTTPException(status_code=422, detail="The file is empty.")
    magic = MAGIC.get(ext)
    if magic and not any(bytes(data[: len(m)]) == m for m in magic):
        raise HTTPException(status_code=422, detail="That file does not look like a real " + ext[1:].upper() + ".")
    stored = f"{uuid.uuid4().hex}{ext}"
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / stored).write_bytes(bytes(data))
    return stored, name[:255]


@router.post("/api/v1/requests", status_code=201)
def create_request(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    background: BackgroundTasks,
    type: Annotated[Literal["embroidered", "dtf"], Form()],
    quantity: Annotated[int, Form()],
    country: Annotated[Literal["UK", "US"], Form()] = "UK",
    width_mm: Annotated[float | None, Form(gt=0, le=1000)] = None,
    height_mm: Annotated[float | None, Form(gt=0, le=1000)] = None,
    colors: Annotated[int | None, Form(ge=1, le=64)] = None,
    needed_by: Annotated[date | None, Form()] = None,
    notes: Annotated[str, Form(max_length=4000)] = "",
    artwork: Annotated[UploadFile | None, File()] = None,
) -> dict:
    ratelimit.check(f"request:{user.id}", 20, 3600)
    site = get_site(db)
    if quantity < site.custom_min_qty:
        raise HTTPException(status_code=422, detail=f"Minimum is {site.custom_min_qty} pieces.")
    if quantity > 1_000_000:
        raise HTTPException(status_code=422, detail="Quantity is too large.")
    stored = original = None
    if artwork is not None and artwork.filename:
        stored, original = save_upload(artwork, settings)
    req = CustomRequest(
        number="CR-" + secrets.token_hex(3).upper(),
        user_id=user.id,
        country=country,
        currency=COUNTRIES[country],
        type=type,
        width_mm=width_mm,
        height_mm=height_mm,
        colors=colors,
        quantity=quantity,
        needed_by=needed_by,
        notes=notes.strip(),
        artwork_file=stored,
        artwork_name=original,
    )
    db.add(req)
    db.commit()
    background.add_task(mailer.deliver, emails.request_received(site, req, user.email))
    return request_out(req)


def _mine(db: Session, user: User, number: str) -> CustomRequest:
    req = db.scalar(
        select(CustomRequest).where(CustomRequest.number == number, CustomRequest.user_id == user.id)
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found.")
    return req


@router.get("/api/v1/requests")
def my_requests(
    user: Annotated[User, Depends(current_user)], db: Annotated[Session, Depends(get_db)]
) -> list[dict]:
    rows = db.scalars(
        select(CustomRequest).where(CustomRequest.user_id == user.id).order_by(CustomRequest.id.desc())
    ).all()
    return [request_out(r) for r in rows]


@router.get("/api/v1/requests/{number}")
def my_request(
    number: str, user: Annotated[User, Depends(current_user)], db: Annotated[Session, Depends(get_db)]
) -> dict:
    return request_out(_mine(db, user, number))


@router.post("/api/v1/requests/{number}/cancel")
def cancel_request(
    number: str,
    background: BackgroundTasks,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    gw: Annotated[StripeGateway, Depends(get_stripe)],
) -> dict:
    req = _mine(db, user, number)
    if req.status not in {"submitted", "quoted", "approved"}:
        raise HTTPException(status_code=409, detail="This request can no longer be cancelled here.")
    _close_payment_page(gw, req.deposit_session_id)
    req.status = "cancelled"
    db.commit()
    background.add_task(mailer.deliver, emails.request_cancelled(get_site(db), req, user.email))
    return request_out(req)


def _close_payment_page(gw: StripeGateway, session_id: str | None) -> None:
    """Only one payment page may be open per payment, so nobody can pay twice or pay a cancelled request."""
    if not session_id:
        return
    try:
        still_unpaid = gw.expire_checkout(session_id)
    except payments.NotConfigured:
        return
    except payments.PaymentError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if not still_unpaid:
        raise HTTPException(status_code=409, detail="Your payment is being confirmed. Please refresh in a moment.")


def _pay(
    db: Session, req: CustomRequest, user: User, gw: StripeGateway, *, amount: int, label: str,
    kind: str, ship: bool,
) -> str:
    _close_payment_page(gw, req.deposit_session_id if kind == "deposit" else req.balance_session_id)
    try:
        result = gw.create_checkout(
            currency=req.currency,
            lines=[{"name": f"{label} for request {req.number}", "unit_amount": amount, "quantity": 1}],
            reference=req.number,
            metadata={"kind": kind, "number": req.number},
            customer_email=user.email,
            collect_shipping_country=("GB" if req.country == "UK" else "US") if ship else None,
            success_path=f"/account/requests/{req.number}?paid=1",
            cancel_path=f"/account/requests/{req.number}",
        )
    except payments.NotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except payments.PaymentError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if kind == "deposit":
        req.deposit_session_id = result.session_id
    else:
        req.balance_session_id = result.session_id
    db.commit()
    return result.url


@router.post("/api/v1/requests/{number}/approve")
def approve_quote(
    number: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    gw: Annotated[StripeGateway, Depends(get_stripe)],
) -> dict:
    """Approve the quote and get the link to pay the deposit. Safe to call again until paid."""
    req = _mine(db, user, number)
    if req.status not in {"quoted", "approved"} or not req.deposit_minor:
        raise HTTPException(status_code=409, detail="There is no quote to approve yet.")
    req.status = "approved"
    url = _pay(db, req, user, gw, amount=req.deposit_minor, label="Deposit", kind="deposit", ship=False)
    return {"checkout_url": url}


@router.post("/api/v1/requests/{number}/pay-balance")
def pay_balance(
    number: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    gw: Annotated[StripeGateway, Depends(get_stripe)],
) -> dict:
    req = _mine(db, user, number)
    if req.status != "balance_due" or not req.balance_minor:
        raise HTTPException(status_code=409, detail="No balance is due yet.")
    url = _pay(db, req, user, gw, amount=req.balance_minor, label="Balance", kind="balance", ship=True)
    return {"checkout_url": url}


def artwork_response(req: CustomRequest, settings: Settings) -> FileResponse:
    if not req.artwork_file:
        raise HTTPException(status_code=404, detail="No artwork was uploaded.")
    path = Path(settings.upload_dir) / req.artwork_file
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File missing.")
    # Always download, never render in the browser (an SVG could contain script).
    return FileResponse(
        path,
        filename=req.artwork_name or req.artwork_file,
        media_type="application/octet-stream",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/api/v1/requests/{number}/artwork")
def my_artwork(
    number: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> FileResponse:
    return artwork_response(_mine(db, user, number), settings)
