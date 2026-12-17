import secrets
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import current_user
from app.models import CustomRequest, Order, OrderItem, ProductStock, User
from app.services import payments
from app.services.payments import StripeGateway, get_stripe
from app.services.pricing import CartError, price_cart

router = APIRouter(tags=["shop"])


class CartLine(BaseModel):
    slug: str = Field(max_length=80)
    quantity: int = Field(ge=1, le=100000)


class CartIn(BaseModel):
    country: Literal["UK", "US"]
    items: list[CartLine] = Field(min_length=1, max_length=50)


def _order_number() -> str:
    return "PN-" + secrets.token_hex(3).upper()


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def order_out(o: Order) -> dict:
    return {
        "number": o.number,
        "status": o.status,
        "country": o.country,
        "currency": o.currency,
        "quantity": o.quantity,
        "subtotal": o.subtotal_minor,
        "discount_percent": o.discount_percent,
        "discount": o.discount_minor,
        "shipping": o.shipping_minor,
        "total": o.total_minor,
        "items": [
            {"name": i.name, "unit_price": i.unit_price_minor, "quantity": i.quantity} for i in o.items
        ],
        "carrier": o.carrier,
        "tracking_number": o.tracking_number,
        "tracking_url": o.tracking_url,
        "created_at": o.created_at.isoformat(),
    }


@router.post("/api/v1/cart/price")
def cart_price(body: CartIn, db: Annotated[Session, Depends(get_db)]) -> dict:
    try:
        priced = price_cart(db, body.country, [(i.slug, i.quantity) for i in body.items])
    except CartError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return priced


@router.post("/api/v1/orders/checkout")
def checkout(
    body: CartIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    stripe_gw: Annotated[StripeGateway, Depends(get_stripe)],
) -> dict:
    try:
        priced = price_cart(db, body.country, [(i.slug, i.quantity) for i in body.items])
    except CartError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    order = Order(
        number=_order_number(),
        user_id=user.id,
        country=priced["country"],
        currency=priced["currency"],
        quantity=priced["quantity"],
        subtotal_minor=priced["subtotal"],
        discount_percent=priced["discount_percent"],
        discount_minor=priced["discount"],
        shipping_minor=priced["shipping"],
        total_minor=priced["total"],
        items=[
            OrderItem(
                product_id=ln["product_id"],
                name=ln["name"],
                unit_price_minor=ln["unit_price"],
                quantity=ln["quantity"],
            )
            for ln in priced["lines"]
        ],
    )
    db.add(order)
    db.flush()

    # One Stripe line for the whole basket keeps the discount exact (no rounding drift per line).
    lines = [
        {
            "name": f"Patch Needle order {order.number} ({order.quantity} patches, "
            f"{order.discount_percent}% off)",
            "unit_amount": order.subtotal_minor - order.discount_minor,
            "quantity": 1,
        }
    ]
    if order.shipping_minor:
        lines.append({"name": "Shipping", "unit_amount": order.shipping_minor, "quantity": 1})
    try:
        result = stripe_gw.create_checkout(
            currency=order.currency,
            lines=lines,
            reference=order.number,
            metadata={"kind": "order", "number": order.number},
            customer_email=user.email,
            collect_shipping_country="GB" if order.country == "UK" else "US",
            success_path=f"/account/orders/{order.number}?paid=1",
            cancel_path="/cart",
        )
    except payments.NotConfigured as exc:
        db.rollback()
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    order.stripe_session_id = result.session_id
    db.commit()
    return {"number": order.number, "checkout_url": result.url}


@router.get("/api/v1/orders")
def my_orders(
    user: Annotated[User, Depends(current_user)], db: Annotated[Session, Depends(get_db)]
) -> list[dict]:
    rows = db.scalars(
        select(Order)
        .where(Order.user_id == user.id, Order.status != "pending_payment")
        .order_by(Order.id.desc())
    ).all()
    return [order_out(o) for o in rows]


@router.get("/api/v1/orders/{number}")
def my_order(
    number: str, user: Annotated[User, Depends(current_user)], db: Annotated[Session, Depends(get_db)]
) -> dict:
    o = db.scalar(select(Order).where(Order.number == number, Order.user_id == user.id))
    if not o:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order_out(o)


def _address(session: dict) -> dict:
    ship = (session.get("shipping_details") or session.get("collected_information", {}).get("shipping_details") or {})
    addr = ship.get("address") or {}
    return {
        "name": ship.get("name") or (session.get("customer_details") or {}).get("name", ""),
        "line1": addr.get("line1", ""),
        "line2": addr.get("line2", "") or "",
        "city": addr.get("city", ""),
        "state": addr.get("state", "") or "",
        "postal_code": addr.get("postal_code", ""),
        "country": addr.get("country", ""),
    }


@router.post("/api/v1/webhooks/stripe")
async def stripe_webhook(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    stripe_gw: Annotated[StripeGateway, Depends(get_stripe)],
    stripe_signature: Annotated[str | None, Header(alias="stripe-signature")] = None,
) -> dict[str, str]:
    payload = await request.body()
    try:
        event = stripe_gw.parse_event(payload, stripe_signature or "")
    except payments.NotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # signature or payload problems
        raise HTTPException(status_code=400, detail="Invalid webhook.") from exc

    if event.get("type") == "checkout.session.completed":
        session = event["data"]["object"]
        if session.get("payment_status") == "paid":
            _fulfil(db, session)
    return {"status": "ok"}


def _fulfil(db: Session, session: dict) -> None:
    sid = session["id"]
    order = db.scalar(select(Order).where(Order.stripe_session_id == sid))
    if order:
        if order.status != "pending_payment":
            return  # Stripe retries webhooks; handle each payment only once
        order.status = "paid"
        order.paid_at = _now()
        order.ship_to = _address(session)
        for item in order.items:
            stock = db.scalar(
                select(ProductStock).where(
                    ProductStock.product_id == item.product_id, ProductStock.country == order.country
                )
            )
            if stock:
                stock.quantity = max(0, stock.quantity - item.quantity)
        db.commit()
        return

    req = db.scalar(select(CustomRequest).where(CustomRequest.deposit_session_id == sid))
    if req and req.status == "approved":
        req.status = "deposit_paid"
        db.commit()
        return
    req = db.scalar(select(CustomRequest).where(CustomRequest.balance_session_id == sid))
    if req and req.status == "balance_due":
        req.status = "balance_paid"
        req.ship_to = _address(session)
        db.commit()

