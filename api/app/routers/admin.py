from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import COUNTRIES, Settings, get_settings
from app.db import get_db
from app.deps import admin_user
from app.models import Category, ContactMessage, CustomRequest, Order, Product, ProductStock, User
from app.routers.custom import artwork_response, request_out
from app.routers.shop import order_out
from app.services import mailer
from app.services.pricing import get_tiers, set_tiers
from app.services.shipping import ShippingError, ShippoGateway, get_shippo

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(admin_user)])

Country = Literal["UK", "US"]


# ------------------------------------------------------------------ catalog

class ProductIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=80)
    name: str = Field(min_length=1, max_length=120)
    type: Literal["embroidered", "dtf"]
    image: str = Field(max_length=255)
    price_gbp: int | None = Field(default=None, ge=1, le=10_000_000)
    price_usd: int | None = Field(default=None, ge=1, le=10_000_000)
    active: bool = True
    category_id: int | None = None


class ProductPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    type: Literal["embroidered", "dtf"] | None = None
    image: str | None = Field(default=None, max_length=255)
    price_gbp: int | None = Field(default=None, ge=1, le=10_000_000)
    price_usd: int | None = Field(default=None, ge=1, le=10_000_000)
    active: bool | None = None
    category_id: int | None = None


class StockIn(BaseModel):
    country: Country
    quantity: int = Field(ge=0, le=10_000_000)


def _product_out(p: Product) -> dict:
    stock = {s.country: s.quantity for s in p.stock}
    return {
        "id": p.id, "slug": p.slug, "name": p.name, "type": p.type, "image": p.image,
        "price_gbp": p.price_gbp, "price_usd": p.price_usd, "active": p.active,
        "category_id": p.category_id,
        "stock": {c: stock.get(c, 0) for c in COUNTRIES},
    }


@router.get("/products")
def list_products(db: Annotated[Session, Depends(get_db)]) -> list[dict]:
    return [_product_out(p) for p in db.scalars(select(Product).order_by(Product.id)).all()]


@router.post("/products", status_code=201)
def create_product(body: ProductIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    if db.scalar(select(Product).where(Product.slug == body.slug)):
        raise HTTPException(status_code=409, detail="That slug is already used.")
    _check_category(db, body.category_id)
    p = Product(**body.model_dump())
    p.stock = [ProductStock(country=c, quantity=0) for c in COUNTRIES]
    db.add(p)
    db.commit()
    return _product_out(p)


def _check_category(db: Session, category_id: int | None) -> None:
    if category_id is not None and not db.get(Category, category_id):
        raise HTTPException(status_code=422, detail="Unknown category.")


def _product(db: Session, product_id: int) -> Product:
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found.")
    return p


@router.patch("/products/{product_id}")
def update_product(product_id: int, body: ProductPatch, db: Annotated[Session, Depends(get_db)]) -> dict:
    p = _product(db, product_id)
    data = body.model_dump(exclude_unset=True)
    if "category_id" in data:
        _check_category(db, data["category_id"])
    for key, value in data.items():
        setattr(p, key, value)
    db.commit()
    return _product_out(p)


@router.put("/products/{product_id}/stock")
def set_stock(product_id: int, body: StockIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    p = _product(db, product_id)
    row = next((s for s in p.stock if s.country == body.country), None)
    if row:
        row.quantity = body.quantity
    else:
        p.stock.append(ProductStock(country=body.country, quantity=body.quantity))
    db.commit()
    return _product_out(p)


# ------------------------------------------------------------------ categories

class CategoryIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=80)
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    sort_order: int = Field(default=0, ge=0, le=10000)
    active: bool = True


class CategoryPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    sort_order: int | None = Field(default=None, ge=0, le=10000)
    active: bool | None = None


def _category_out(c: Category) -> dict:
    return {"id": c.id, "slug": c.slug, "name": c.name, "description": c.description,
            "sort_order": c.sort_order, "active": c.active}


@router.get("/categories")
def list_categories(db: Annotated[Session, Depends(get_db)]) -> list[dict]:
    rows = db.scalars(select(Category).order_by(Category.sort_order, Category.name)).all()
    return [_category_out(c) for c in rows]


@router.post("/categories", status_code=201)
def create_category(body: CategoryIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    if db.scalar(select(Category).where(Category.slug == body.slug)):
        raise HTTPException(status_code=409, detail="That slug is already used.")
    c = Category(**body.model_dump())
    db.add(c)
    db.commit()
    return _category_out(c)


@router.patch("/categories/{category_id}")
def update_category(category_id: int, body: CategoryPatch, db: Annotated[Session, Depends(get_db)]) -> dict:
    c = db.get(Category, category_id)
    if not c:
        raise HTTPException(status_code=404, detail="Category not found.")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(c, key, value)
    db.commit()
    return _category_out(c)


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, db: Annotated[Session, Depends(get_db)]) -> None:
    c = db.get(Category, category_id)
    if not c:
        raise HTTPException(status_code=404, detail="Category not found.")
    # products keep existing, they just become uncategorised
    for p in db.scalars(select(Product).where(Product.category_id == c.id)).all():
        p.category_id = None
    db.delete(c)
    db.commit()


class TiersIn(BaseModel):
    tiers: list[tuple[int, int]] = Field(min_length=1, max_length=12)


@router.get("/discounts")
def get_discounts(db: Annotated[Session, Depends(get_db)]) -> dict:
    return {"tiers": [{"min_quantity": m, "percent": p} for m, p in get_tiers(db)]}


@router.put("/discounts")
def put_discounts(body: TiersIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    mins = [m for m, _ in body.tiers]
    if len(set(mins)) != len(mins) or any(m < 1 for m in mins):
        raise HTTPException(status_code=422, detail="Each tier needs a different minimum of 1 or more.")
    if any(not 0 <= p <= 90 for _, p in body.tiers):
        raise HTTPException(status_code=422, detail="Percent must be between 0 and 90.")
    ordered = sorted(body.tiers)
    if any(b[1] < a[1] for a, b in zip(ordered, ordered[1:])):
        raise HTTPException(status_code=422, detail="A bigger order must never get a smaller discount.")
    set_tiers(db, ordered)
    return get_discounts(db)


# ------------------------------------------------------------------ ready-made orders

@router.get("/orders")
def list_orders(db: Annotated[Session, Depends(get_db)], status: str | None = None) -> list[dict]:
    q = select(Order).where(Order.status != "pending_payment").order_by(Order.id.desc())
    if status:
        q = q.where(Order.status == status)
    return [{**order_out(o), "ship_to": o.ship_to} for o in db.scalars(q).all()]


@router.post("/orders/{number}/pack")
def pack_order(
    number: str,
    db: Annotated[Session, Depends(get_db)],
    shippo: Annotated[ShippoGateway, Depends(get_shippo)],
) -> dict:
    """Mark packed: buys the Royal Mail / USPS label and stores the tracking details."""
    o = db.scalar(select(Order).where(Order.number == number))
    if not o:
        raise HTTPException(status_code=404, detail="Order not found.")
    if o.status != "paid":
        raise HTTPException(status_code=409, detail="Only paid orders can be packed.")
    if not o.ship_to:
        raise HTTPException(status_code=409, detail="This order has no shipping address.")
    try:
        label = shippo.buy_label(country=o.country, ship_to=o.ship_to)
    except ShippingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    o.status = "packed"
    o.carrier, o.tracking_number = label.carrier, label.tracking_number
    o.tracking_url, o.label_url = label.tracking_url, label.label_url
    db.commit()
    _notify_shipped(db, o.user_id, o.number, label.tracking_number, label.tracking_url)
    return {**order_out(o), "label_url": o.label_url}


@router.post("/orders/{number}/delivered")
def delivered(number: str, db: Annotated[Session, Depends(get_db)]) -> dict:
    o = db.scalar(select(Order).where(Order.number == number))
    if not o or o.status != "packed":
        raise HTTPException(status_code=409, detail="Only packed orders can be marked delivered.")
    o.status = "delivered"
    db.commit()
    return order_out(o)


def _notify_shipped(db: Session, user_id: int, number: str, tracking: str, url: str) -> None:
    user = db.get(User, user_id)
    if user:
        try:
            mailer.send_mail(
                user.email, f"Your Patch Needle order {number} is on its way",
                f"Tracking number: {tracking}\n{url}\n\nYou can also see it under your account.",
            )
        except Exception:  # a mail problem must not undo a bought label
            pass


# ------------------------------------------------------------------ custom requests

@router.get("/requests")
def list_requests(db: Annotated[Session, Depends(get_db)], status: str | None = None) -> list[dict]:
    q = select(CustomRequest).order_by(CustomRequest.id.desc())
    if status:
        q = q.where(CustomRequest.status == status)
    out = []
    for r in db.scalars(q).all():
        user = db.get(User, r.user_id)
        out.append({**request_out(r), "customer_email": user.email if user else "", "ship_to": r.ship_to})
    return out


def _req(db: Session, number: str) -> CustomRequest:
    r = db.scalar(select(CustomRequest).where(CustomRequest.number == number))
    if not r:
        raise HTTPException(status_code=404, detail="Request not found.")
    return r


class QuoteIn(BaseModel):
    total: int = Field(gt=0, le=100_000_000, description="Total price in minor units, taxes included")
    note: str = Field(default="", max_length=4000)


@router.post("/requests/{number}/quote")
def quote_request(
    number: str, body: QuoteIn, db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict:
    r = _req(db, number)
    if r.status not in {"submitted", "quoted"}:
        raise HTTPException(status_code=409, detail="This request can no longer be re-quoted.")
    r.quote_total_minor = body.total
    r.deposit_minor = round(body.total * settings.deposit_percent / 100)
    r.balance_minor = body.total - r.deposit_minor
    r.quote_note = body.note.strip()
    r.status = "quoted"
    db.commit()
    user = db.get(User, r.user_id)
    if user:
        try:
            mailer.send_mail(
                user.email, f"Your Patch Needle quote {r.number} is ready",
                "Your quote is ready. Sign in to review and approve it. Nothing is charged until you approve.",
            )
        except Exception:
            pass
    return request_out(r)


class AdvanceIn(BaseModel):
    to: Literal["in_production", "ready", "balance_due"]


NEXT_STEP = {
    "deposit_paid": "in_production",
    "in_production": "ready",
    "ready": "balance_due",
}


@router.post("/requests/{number}/advance")
def advance_request(number: str, body: AdvanceIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    r = _req(db, number)
    if NEXT_STEP.get(r.status) != body.to:
        raise HTTPException(status_code=409, detail=f"Cannot move from {r.status} to {body.to}.")
    r.status = body.to
    db.commit()
    if body.to == "balance_due":
        user = db.get(User, r.user_id)
        if user:
            try:
                mailer.send_mail(
                    user.email, f"Your patches {r.number} are ready: pay the balance",
                    "Your patches are finished. Sign in to pay the balance and we will ship them.",
                )
            except Exception:
                pass
    return request_out(r)


@router.post("/requests/{number}/ship")
def ship_request(
    number: str,
    db: Annotated[Session, Depends(get_db)],
    shippo: Annotated[ShippoGateway, Depends(get_shippo)],
) -> dict:
    r = _req(db, number)
    if r.status != "balance_paid":
        raise HTTPException(status_code=409, detail="The balance must be paid before shipping.")
    if not r.ship_to:
        raise HTTPException(status_code=409, detail="This request has no shipping address.")
    try:
        label = shippo.buy_label(country=r.country, ship_to=r.ship_to)
    except ShippingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    r.status = "shipped"
    r.carrier, r.tracking_number = label.carrier, label.tracking_number
    r.tracking_url, r.label_url = label.tracking_url, label.label_url
    db.commit()
    _notify_shipped(db, r.user_id, r.number, label.tracking_number, label.tracking_url)
    return {**request_out(r), "label_url": r.label_url}


@router.get("/requests/{number}/artwork")
def admin_artwork(
    number: str, db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> FileResponse:
    return artwork_response(_req(db, number), settings)


# ------------------------------------------------------------------ contact messages

@router.get("/messages")
def list_messages(db: Annotated[Session, Depends(get_db)]) -> list[dict]:
    rows = db.scalars(select(ContactMessage).order_by(ContactMessage.id.desc()).limit(200)).all()
    return [
        {"id": m.id, "name": m.name, "email": m.email, "whatsapp": m.whatsapp, "message": m.message,
         "handled": m.handled, "created_at": m.created_at.isoformat()}
        for m in rows
    ]


class HandledIn(BaseModel):
    handled: bool


@router.patch("/messages/{message_id}")
def mark_message(message_id: int, body: HandledIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    m = db.get(ContactMessage, message_id)
    if not m:
        raise HTTPException(status_code=404, detail="Message not found.")
    m.handled = body.handled
    db.commit()
    return {"id": m.id, "handled": m.handled}
