from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import COUNTRIES, Settings, get_settings
from app.db import get_db
from app.deps import admin_user
from app.models import Category, ContactMessage, CustomRequest, Order, Product, ProductStock, User
from app.routers.custom import artwork_response, request_out
from app.routers.shop import order_out
from app.services import emails, mailer, media
from app.services.pricing import get_tiers, set_tiers
from app.services.shipping import Label, LabelUncertain, ShippingError, ShippoGateway, get_shippo
from app.services.site import SiteSettings, get_site, notify_list, save_site

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(admin_user)])

Country = Literal["UK", "US"]


# ------------------------------------------------------------------ catalog

IMAGE = r"^(/images/[A-Za-z0-9._-]+|/api/v1/media/[a-f0-9]{32}\.(png|webp))$"


class ProductIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=80)
    name: str = Field(min_length=1, max_length=120)
    type: Literal["embroidered", "dtf"]
    image: str = Field(max_length=255, pattern=IMAGE)
    description: str = Field(default="", max_length=5000)
    price_gbp: int | None = Field(default=None, ge=1, le=10_000_000)
    price_usd: int | None = Field(default=None, ge=1, le=10_000_000)
    sell_uk: bool = True
    sell_us: bool = True
    featured: bool = False
    active: bool = True
    category_id: int | None = None
    stock_uk: int = Field(default=0, ge=0, le=10_000_000)
    stock_us: int = Field(default=0, ge=0, le=10_000_000)


class ProductPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    type: Literal["embroidered", "dtf"] | None = None
    image: str | None = Field(default=None, max_length=255, pattern=IMAGE)
    description: str | None = Field(default=None, max_length=5000)
    price_gbp: int | None = Field(default=None, ge=1, le=10_000_000)
    price_usd: int | None = Field(default=None, ge=1, le=10_000_000)
    sell_uk: bool | None = None
    sell_us: bool | None = None
    featured: bool | None = None
    active: bool | None = None
    category_id: int | None = None

    @model_validator(mode="after")
    def _no_empty_required(self):
        # Only the prices and the category may be cleared.
        for key in self.model_fields_set - {"price_gbp", "price_usd", "category_id"}:
            if getattr(self, key) is None:
                raise ValueError(f"{key} cannot be empty")
        return self


class StockIn(BaseModel):
    country: Country
    quantity: int = Field(ge=0, le=10_000_000)


def _product_out(p: Product) -> dict:
    stock = {s.country: s.quantity for s in p.stock}
    return {
        "id": p.id, "slug": p.slug, "name": p.name, "type": p.type, "image": p.image,
        "price_gbp": p.price_gbp, "price_usd": p.price_usd, "active": p.active,
        "description": p.description, "featured": p.featured, "sell_uk": p.sell_uk, "sell_us": p.sell_us,
        "category_id": p.category_id,
        "stock": {c: stock.get(c, 0) for c in COUNTRIES},
    }


@router.get("/products")
def list_products(db: Annotated[Session, Depends(get_db)]) -> list[dict]:
    return [_product_out(p) for p in db.scalars(select(Product).order_by(Product.id.desc())).all()]


@router.post("/products", status_code=201)
def create_product(body: ProductIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    if db.scalar(select(Product).where(Product.slug == body.slug)):
        raise HTTPException(status_code=409, detail="That slug is already used.")
    _check_category(db, body.category_id)
    p = Product(**body.model_dump(exclude={"stock_uk", "stock_us"}))
    p.stock = [ProductStock(country="UK", quantity=body.stock_uk), ProductStock(country="US", quantity=body.stock_us)]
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
    q = select(Order).where(Order.status.not_in(("pending_payment", "expired"))).order_by(Order.id.desc())
    if status:
        q = q.where(Order.status == status)
    return [_admin_order(db, o) for o in db.scalars(q).all()]


def _admin_order(db: Session, o: Order) -> dict:
    user = db.get(User, o.user_id)
    return {
        **order_out(o), "ship_to": o.ship_to, "label_url": o.label_url, "payment_note": o.payment_note,
        "customer_email": user.email if user else "",
        "suggested_weight_g": get_site(db).parcel_weight(o.quantity),
    }


class ShipIn(BaseModel):
    """Leave `carrier` empty to buy a label through Shippo; fill it in when posted another way."""

    model_config = ConfigDict(str_strip_whitespace=True)

    weight_g: int | None = Field(default=None, ge=1, le=70_000)
    carrier: str = Field(default="", max_length=60)
    tracking_number: str = Field(default="", max_length=120)
    tracking_url: str = Field(default="", max_length=500, pattern=r"^(https?://\S+)?$")


def _claim(db: Session, model, number: str, allowed: tuple[str, ...], busy: str) -> bool:
    """Move to the 'label being bought' status in one step, so a double click cannot buy two labels."""
    result = db.execute(
        update(model).where(model.number == number, model.status.in_(allowed)).values(status=busy)
        .execution_options(synchronize_session=False)
    )
    db.commit()
    return result.rowcount == 1


def _ship(db: Session, model, number: str, ready: str, busy: str, done: str, body: ShipIn,
          shippo: ShippoGateway, background: BackgroundTasks):
    row = db.scalar(select(model).where(model.number == number))
    if not row:
        raise HTTPException(status_code=404, detail="Not found.")
    if not body.carrier and row.status == ready and not row.ship_to:
        raise HTTPException(status_code=409, detail="There is no shipping address.")
    # Entering the details by hand is also the way out when Shippo did not confirm a label.
    allowed = (ready, busy) if body.carrier else (ready,)
    if not _claim(db, model, number, allowed, busy):
        raise HTTPException(status_code=409, detail="It must be paid, and not shipped yet.")
    db.refresh(row)
    site = get_site(db)
    user = db.get(User, row.user_id)
    if body.carrier:
        label = Label(body.carrier, body.tracking_number, body.tracking_url, "")
    else:
        try:
            label = shippo.buy_label(
                country=row.country, ship_to=row.ship_to, site=site, email=user.email,
                weight_g=body.weight_g or site.parcel_weight(row.quantity),
            )
        except ShippingError as exc:
            if not isinstance(exc, LabelUncertain):
                row.status = ready  # nothing was bought, so it can be tried again
                db.commit()
            raise HTTPException(status_code=502, detail=str(exc)) from exc
    row.status = done
    row.carrier, row.tracking_number = label.carrier, label.tracking_number or None
    row.tracking_url, row.label_url = label.tracking_url or None, label.label_url or None
    db.commit()
    kind = "orders" if model is Order else "requests"
    mail = emails.shipped(site, user.email, row.number, kind, label.carrier, label.tracking_number, label.tracking_url)
    background.add_task(mailer.deliver, [mail])
    return row


@router.post("/orders/{number}/pack")
def pack_order(
    number: str,
    background: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
    shippo: Annotated[ShippoGateway, Depends(get_shippo)],
    body: ShipIn | None = None,
) -> dict:
    """Mark packed: buys the Royal Mail / USPS label, or stores tracking details typed by the admin."""
    o = _ship(db, Order, number, "paid", "packing", "packed", body or ShipIn(), shippo, background)
    return _admin_order(db, o)


@router.post("/orders/{number}/delivered")
def delivered(number: str, db: Annotated[Session, Depends(get_db)]) -> dict:
    o = db.scalar(select(Order).where(Order.number == number))
    if not o or o.status != "packed":
        raise HTTPException(status_code=409, detail="Only packed orders can be marked delivered.")
    o.status = "delivered"
    db.commit()
    return order_out(o)


# ------------------------------------------------------------------ custom requests

@router.get("/requests")
def list_requests(db: Annotated[Session, Depends(get_db)], status: str | None = None) -> list[dict]:
    q = select(CustomRequest).order_by(CustomRequest.id.desc())
    if status:
        q = q.where(CustomRequest.status == status)
    site = get_site(db)
    out = []
    for r in db.scalars(q).all():
        user = db.get(User, r.user_id)
        out.append({**request_out(r), "customer_email": user.email if user else "", "ship_to": r.ship_to,
                    "label_url": r.label_url, "payment_note": r.payment_note,
                    "suggested_weight_g": site.parcel_weight(r.quantity)})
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
    number: str, body: QuoteIn, background: BackgroundTasks, db: Annotated[Session, Depends(get_db)],
) -> dict:
    r = _req(db, number)
    if r.status not in {"submitted", "quoted"}:
        raise HTTPException(status_code=409, detail="This request can no longer be re-quoted.")
    site = get_site(db)
    r.quote_total_minor = body.total
    r.deposit_minor = round(body.total * site.deposit_percent / 100)
    r.balance_minor = body.total - r.deposit_minor
    r.quote_note = body.note.strip()
    r.status = "quoted"
    db.commit()
    background.add_task(mailer.deliver, [emails.quote_ready(site, r, db.get(User, r.user_id).email)])
    return request_out(r)


class AdvanceIn(BaseModel):
    to: Literal["in_production", "ready", "balance_due"]


NEXT_STEP = {
    "deposit_paid": "in_production",
    "in_production": "ready",
    "ready": "balance_due",
}


@router.post("/requests/{number}/advance")
def advance_request(number: str, body: AdvanceIn, background: BackgroundTasks, db: Annotated[Session, Depends(get_db)]) -> dict:
    r = _req(db, number)
    if NEXT_STEP.get(r.status) != body.to:
        raise HTTPException(status_code=409, detail=f"Cannot move from {r.status} to {body.to}.")
    r.status = body.to
    db.commit()
    if body.to == "balance_due":
        if r.balance_minor:
            background.add_task(mailer.deliver, [emails.balance_due(get_site(db), r, db.get(User, r.user_id).email)])
    return request_out(r)


@router.post("/requests/{number}/ship")
def ship_request(
    number: str,
    background: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
    shippo: Annotated[ShippoGateway, Depends(get_shippo)],
    body: ShipIn | None = None,
) -> dict:
    r = _ship(db, CustomRequest, number, "balance_paid", "shipping", "shipped", body or ShipIn(), shippo, background)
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


# ------------------------------------------------------------------ settings and pictures

@router.post("/media", status_code=201)
def upload_media(
    kind: Annotated[Literal["product", "logo", "icon"], Form()], file: Annotated[UploadFile, File()]
) -> dict[str, str]:
    return {"url": media.save_image(file.file.read(media.MAX_BYTES + 1), kind)}


@router.get("/settings")
def read_settings(db: Annotated[Session, Depends(get_db)]) -> SiteSettings:
    return get_site(db)


@router.put("/settings")
def write_settings(body: SiteSettings, db: Annotated[Session, Depends(get_db)]) -> SiteSettings:
    return save_site(db, body)


@router.get("/status")
def integration_status(
    db: Annotated[Session, Depends(get_db)], settings: Annotated[Settings, Depends(get_settings)]
) -> dict:
    """Which services have keys on the server. Never returns the keys."""
    return {
        "email": bool(settings.smtp_host),
        "stripe": bool(settings.stripe_secret_key),
        "stripe_test_mode": settings.stripe_secret_key.startswith(("sk_test_", "rk_test_")),
        "stripe_webhook": bool(settings.stripe_webhook_secret),
        "shippo": bool(settings.shippo_api_key),
        "google": bool(settings.google_client_id),
        "notify": notify_list(get_site(db)),
    }


@router.post("/test-email")
def send_test_email(
    user: Annotated[User, Depends(admin_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, str]:
    if not settings.smtp_host:
        raise HTTPException(status_code=409, detail="Email is not set up yet: add the SMTP_ values to the server's .env.")
    m = emails.test_message(get_site(db), user.email)
    try:
        mailer.send_mail(m.to, m.subject, m.text, html=m.html)
    except Exception as exc:  # shown to the admin so it can be fixed
        raise HTTPException(status_code=502, detail=f"The email server said: {exc}") from exc
    return {"sent_to": user.email}
