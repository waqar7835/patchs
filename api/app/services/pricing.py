import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import COUNTRIES, DEFAULT_DISCOUNT_TIERS, discount_percent, get_settings
from app.models import Product, ProductStock, Setting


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


def price_cart(db: Session, country: str, items: list[tuple[str, int]]) -> dict:
    """Price a ready-made cart. The discount tier is chosen by total pieces across all designs.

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
        if not row or row[1] <= 0:
            raise CartError(f"This patch is not available in {country}.")
        product, in_stock = row
        unit = product.price_gbp if country == "UK" else product.price_usd
        if unit is None:
            raise CartError(f"{product.name} has no price yet.")
        if qty > in_stock:
            raise CartError(f"Only {in_stock} of {product.name} in stock.")
        lines.append(
            {"product_id": product.id, "slug": slug, "name": product.name, "unit_price": unit, "quantity": qty}
        )
        subtotal += unit * qty
        total_qty += qty

    pct = discount_percent(total_qty, get_tiers(db))
    discount = round(subtotal * pct / 100)
    shipping = get_settings().shipping_minor(country)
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
