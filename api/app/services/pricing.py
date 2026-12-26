import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import COUNTRIES, DEFAULT_DISCOUNT_TIERS, discount_percent
from app.models import Product, ProductStock, Setting
from app.services.site import get_site


class CartError(ValueError):
    pass


def get_tiers(db: Session) -> list[tuple[int, int]]:
    row = db.get(Setting, "discount_tiers")
    if not row:
        return list(DEFAULT_DISCOUNT_TIERS)
    return [(int(m), int(p)) for m, p in json.loads(row.value)]


def set_tiers(db: Session, tiers: list[tuple[int, int]]) -> None:
    value = json.dumps(sorted(tiers))
    row = db.get(Setting, "discount_tiers")
    if row:
        row.value = value
    else:
        db.add(Setting(key="discount_tiers", value=value))
    db.commit()


def price_cart(
    db: Session, country: str, items: list[tuple[str, int]], held: dict[int, int] | None = None
) -> dict:
    """Price a ready-made cart. The discount tier is chosen by total pieces across all designs.

    `held` is stock the customer already holds in their own unpaid checkout (product id -> pieces).
    Prices already include taxes. Raises CartError with a message safe to show the customer.
    """
    if country not in COUNTRIES:
        raise CartError("Unknown country.")
    if not items:
        raise CartError("Your cart is empty.")

    merged: dict[str, int] = {}
    for slug, qty in items:
        if qty < 1:
            raise CartError("Quantity must be at least 1.")
        merged[slug] = merged.get(slug, 0) + qty

    lines = []
    subtotal = 0
    total_qty = 0
    for slug, qty in merged.items():
        row = db.execute(
            select(Product, ProductStock.quantity)
            .join(ProductStock, ProductStock.product_id == Product.id)
            .where(Product.slug == slug, Product.active.is_(True), ProductStock.country == country)
        ).first()
        where = "the UK" if country == "UK" else "the USA"
        if not row:
            raise CartError(f"A patch in your cart ({slug}) is no longer available. Please remove it.")
        product, in_stock = row
        in_stock += (held or {}).get(product.id, 0)
        if not product.sold_in(country) or in_stock <= 0:
            raise CartError(f"{product.name} is not available in {where} right now. Please remove it.")
        unit = product.price_in(country)
        if unit is None:
            raise CartError(f"{product.name} has no price yet.")
        if qty > in_stock:
            raise CartError(f"Only {in_stock} of {product.name} in stock.")
        lines.append(
            {"product_id": product.id, "slug": slug, "name": product.name,
             "image": product.image, "in_stock": in_stock, "unit_price": unit, "quantity": qty}
        )
        subtotal += unit * qty
        total_qty += qty

    pct = discount_percent(total_qty, get_tiers(db))
    discount = round(subtotal * pct / 100)
    shipping = get_site(db).shipping_minor(country)
    return {
        "country": country,
        "currency": COUNTRIES[country],
        "lines": lines,
        "quantity": total_qty,
        "subtotal": subtotal,
        "discount_percent": pct,
        "discount": discount,
        "shipping": shipping,
        "total": subtotal - discount + shipping,
    }
