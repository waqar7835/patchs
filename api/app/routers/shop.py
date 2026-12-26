import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.db import get_db
from app.deps import current_user, optional_user
from app.models import Order, OrderItem, User
from app.services import mailer, orders, payments
from app.services.payments import StripeGateway, get_stripe
from app.services.pricing import CartError, price_cart

router = APIRouter(tags=["shop"])


class CartLine(BaseModel):
    slug: str = Field(max_length=80, pattern=r"^[a-z0-9-]+$")
    quantity: int = Field(ge=1, le=100000)


class CartIn(BaseModel):
    country: Literal["UK", "US"]
    items: list[CartLine] = Field(min_length=1, max_length=50)


class CheckoutIn(CartIn):
    buy_now: bool = False  # one patch bought directly; the saved cart is left alone


def _order_number() -> str:
    return "PN-" + secrets.token_hex(3).upper()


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
def cart_price(
    body: CartIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User | None, Depends(optional_user)],
) -> dict:
    orders.release_stale(db)
    try:
        return price_cart(
            db, body.country, [(i.slug, i.quantity) for i in body.items], orders.held_by(db, user, body.country)
        )
    except CartError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/api/v1/orders/checkout")
def checkout(
    body: CheckoutIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[Session, Depends(get_db)],
    stripe_gw: Annotated[StripeGateway, Depends(get_stripe)],
) -> dict:
    ratelimit.check(f"checkout:{user.id}", 30, 3600)
    try:
        orders.release_stale(db)
        orders.release_own_pending(db, user, stripe_gw)
        priced = price_cart(db, body.country, [(i.slug, i.quantity) for i in body.items])
    except CartError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except payments.NotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except payments.PaymentError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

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
    try:
        orders.reserve(db, order)
    except CartError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # Saved before calling Stripe, so no database lock is held while waiting for the network.
    db.commit()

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
            success_path=f"/account/orders/{order.number}?paid=1" + ("" if body.buy_now else "&cart=1"),
            cancel_path=f"/cart?buy={body.items[0].slug}&qty={body.items[0].quantity}" if body.buy_now else "/cart",
        )
    except (payments.NotConfigured, payments.PaymentError) as exc:
        orders.release(db, order.id)
        code = 503 if isinstance(exc, payments.NotConfigured) else 502
        raise HTTPException(status_code=code, detail=str(exc)) from exc
    order.stripe_session_id = result.session_id
    db.commit()
    return {"number": order.number, "checkout_url": result.url}


@router.get("/api/v1/orders")
def my_orders(
    user: Annotated[User, Depends(current_user)], db: Annotated[Session, Depends(get_db)]
) -> list[dict]:
    rows = db.scalars(
        select(Order)
        .where(Order.user_id == user.id, Order.status.not_in(("pending_payment", "expired")))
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


async def _raw_body(request: Request) -> bytes:
    return await request.body()


@router.post("/api/v1/webhooks/stripe")
def stripe_webhook(
    payload: Annotated[bytes, Depends(_raw_body)],
    background: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
    stripe_gw: Annotated[StripeGateway, Depends(get_stripe)],
    stripe_signature: Annotated[str | None, Header(alias="stripe-signature")] = None,
) -> dict[str, str]:
    try:
        event = stripe_gw.parse_event(payload, stripe_signature or "")
    except payments.NotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # signature or payload problems
        raise HTTPException(status_code=400, detail="Invalid webhook.") from exc

    kind = event.get("type")
    if kind in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        session = event["data"]["object"]
        if session.get("payment_status") == "paid":
            background.add_task(mailer.deliver, orders.payment_received(db, session))
    elif kind == "checkout.session.expired":
        order_id = db.scalar(select(Order.id).where(Order.stripe_session_id == event["data"]["object"]["id"]))
        if order_id:
            orders.release(db, order_id)
    return {"status": "ok"}
