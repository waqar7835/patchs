"""Stock holding and what happens when Stripe says something was paid.

Stock is taken when the customer goes to pay, not when they have paid, so two people can never
buy the same last patch. If they do not pay, it is given back.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import CustomRequest, Order, OrderItem, ProductStock, User
from app.services import emails
from app.services.emails import Mail
from app.services.payments import StripeGateway
from app.services.pricing import CartError
from app.services.site import get_site

# Longer than the life of a Stripe payment page (31 minutes), so a late payment message still fits.
HOLD = timedelta(minutes=45)


def now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _take(db: Session, product_id: int, country: str, quantity: int) -> bool:
    """One database statement, so it is safe when two customers check out at the same moment."""
    result = db.execute(
        update(ProductStock)
        .where(ProductStock.product_id == product_id, ProductStock.country == country, ProductStock.quantity >= quantity)
        .values(quantity=ProductStock.quantity - quantity)
        .execution_options(synchronize_session=False)
    )
    return result.rowcount == 1


def reserve(db: Session, order: Order) -> None:
    for item in sorted(order.items, key=lambda i: i.product_id):
        if not _take(db, item.product_id, order.country, item.quantity):
            db.rollback()
            raise CartError(f"{item.name} just sold out or has fewer left. Please check your cart.")
    order.stock_reserved = True


def _locked(db: Session, model, row_id: int):
    return db.scalar(
        select(model).where(model.id == row_id).with_for_update().execution_options(populate_existing=True)
    )


def release(db: Session, order_id: int) -> None:
    order = _locked(db, Order, order_id)
    if order and order.status == "pending_payment":
        if order.stock_reserved:
            for item in sorted(order.items, key=lambda i: i.product_id):
                db.execute(
                    update(ProductStock)
                    .where(ProductStock.product_id == item.product_id, ProductStock.country == order.country)
                    .values(quantity=ProductStock.quantity + item.quantity)
                    .execution_options(synchronize_session=False)
                )
        order.stock_reserved = False
        order.status = "expired"
    db.commit()


def release_stale(db: Session) -> None:
    """Give back stock of payments that ran out, even if Stripe's message about it never came."""
    ids = db.scalars(
        select(Order.id).where(Order.status == "pending_payment", Order.created_at < now() - HOLD)
    ).all()
    for order_id in ids:
        release(db, order_id)


def release_own_pending(db: Session, user: User, gw: StripeGateway) -> None:
    """A new checkout replaces the customer's earlier unpaid one."""
    rows = db.scalars(select(Order).where(Order.user_id == user.id, Order.status == "pending_payment")).all()
    for order in rows:
        if not order.stripe_session_id or gw.expire_checkout(order.stripe_session_id):
            release(db, order.id)


def held_by(db: Session, user: User | None, country: str) -> dict[int, int]:
    """Pieces per product held by this customer's own unpaid checkout (they may still buy those)."""
    if not user:
        return {}
    held: dict[int, int] = {}
    rows = db.execute(
        select(OrderItem.product_id, OrderItem.quantity)
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.user_id == user.id, Order.status == "pending_payment",
               Order.stock_reserved.is_(True), Order.country == country)
    ).all()
    for product_id, quantity in rows:
        held[product_id] = held.get(product_id, 0) + quantity
    return held


# ------------------------------------------------------------------ payments

def _address(session: dict) -> dict:
    ship = (
        session.get("shipping_details")
        or (session.get("collected_information") or {}).get("shipping_details")
        or {}
    )
    addr = ship.get("address") or {}
    keys = ("line1", "line2", "city", "state", "postal_code", "country")
    return {
        "name": ship.get("name") or (session.get("customer_details") or {}).get("name") or "",
        **{k: addr.get(k) or "" for k in keys},
    }


def payment_received(db: Session, session: dict) -> list[Mail]:
    """Record a paid Stripe checkout. Returns the emails to send. Safe to call twice."""
    sid = session["id"]
    meta = session.get("metadata") or {}
    kind, number = meta.get("kind"), meta.get("number")

    order_match = Order.number == number if kind == "order" else Order.stripe_session_id == sid
    order_id = db.scalar(select(Order.id).where(order_match))
    if order_id:
        return _order_paid(db, _locked(db, Order, order_id), session)

    if kind in ("deposit", "balance"):
        req_id = db.scalar(select(CustomRequest.id).where(CustomRequest.number == number))
    else:
        req_id = db.scalar(select(CustomRequest.id).where(CustomRequest.deposit_session_id == sid))
        kind = "deposit" if req_id else "balance"
        req_id = req_id or db.scalar(select(CustomRequest.id).where(CustomRequest.balance_session_id == sid))
    if req_id:
        return _request_paid(db, _locked(db, CustomRequest, req_id), session, kind)
    return []


def _order_paid(db: Session, order: Order, session: dict) -> list[Mail]:
    if order.status not in ("pending_payment", "expired"):
        db.commit()
        return []  # Stripe repeats messages; handle each payment only once
    if not order.stock_reserved:
        # Paid after the hold ended: take the stock again, and tell the admin if it is gone.
        short = [i.name for i in order.items if not _take(db, i.product_id, order.country, i.quantity)]
        if short:
            order.payment_note = (
                "Paid after the stock hold ended and there is not enough stock left for: " + ", ".join(short)
                + ". Restock it or refund the customer in Stripe."
            )
        order.stock_reserved = True
    order.status = "paid"
    order.paid_at = now()
    order.ship_to = _address(session)
    db.commit()
    user = db.get(User, order.user_id)
    return emails.order_paid(get_site(db), order, user.email)


def _request_paid(db: Session, req: CustomRequest, session: dict, kind: str) -> list[Mail]:
    sid = session["id"]
    site = get_site(db)
    user = db.get(User, req.user_id)
    waiting = {"deposit": ("quoted", "approved"), "balance": ("balance_due",)}[kind]
    if req.status in waiting:
        if kind == "deposit":
            req.status, req.deposit_session_id = "deposit_paid", sid
        else:
            req.status, req.balance_session_id, req.ship_to = "balance_paid", sid, _address(session)
        db.commit()
        build = emails.deposit_paid if kind == "deposit" else emails.balance_paid
        return build(site, req, user.email)

    counted = req.deposit_session_id if kind == "deposit" else req.balance_session_id
    if (sid == counted and req.status != "cancelled") or sid in req.payment_note:
        db.commit()
        return []  # repeated message
    why = "after the request was cancelled" if req.status == "cancelled" else "a second time"
    note = f"The {kind} was paid {why} (Stripe checkout {sid}). Refund it in Stripe or contact the customer."
    req.payment_note = f"{req.payment_note}\n{note}".strip()
    db.commit()
    return emails.payment_problem(site, req.number, f"{note} Customer: {user.email}.")
