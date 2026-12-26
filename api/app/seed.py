"""Sample catalog for local development only. Safe to run repeatedly."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Category, Product, ProductStock

CATEGORIES = [
    ("outdoors", "Outdoors", "Mountains, campfires and trail badges."),
    ("skulls-and-biker", "Skulls and biker", "Bold skull and biker style patches."),
    ("floral", "Floral", "Flowers and botanical designs."),
]

SAMPLE = [
    ("mountain-explorer", "Mountain Explorer", "embroidered", "/images/prod1.jpg", "outdoors"),
    ("classic-skull", "Classic Skull", "embroidered", "/images/prod2.jpg", "skulls-and-biker"),
    ("wildflower", "Wildflower", "dtf", "/images/prod3.jpg", "floral"),
    ("campfire-badge", "Campfire Badge", "embroidered", "/images/prod4.jpg", "outdoors"),
]


def seed(db: Session) -> int:
    created = 0
    cats = {}
    for i, (slug, name, desc) in enumerate(CATEGORIES):
        cat = db.scalar(select(Category).where(Category.slug == slug))
        if not cat:
            cat = Category(slug=slug, name=name, description=desc, sort_order=i)
            db.add(cat)
            db.flush()
        cats[slug] = cat
    for slug, name, kind, image, cat_slug in SAMPLE:
        if db.scalar(select(Product).where(Product.slug == slug)):
            continue
        product = Product(
            slug=slug, name=name, type=kind, image=image, active=True, category_id=cats[cat_slug].id,
            price_gbp=499, price_usd=599, featured=True,
        )
        product.stock = [
            ProductStock(country="UK", quantity=100),
            ProductStock(country="US", quantity=100),
        ]
        db.add(product)
        created += 1
    db.commit()
    return created


if __name__ == "__main__":
    with SessionLocal() as session:
        print(f"seeded {seed(session)} products")
