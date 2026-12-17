"""Sample catalog so the pages have something to show. Safe to run repeatedly."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Product, ProductStock

SAMPLE = [
    ("mountain-explorer", "Mountain Explorer", "embroidered", "/images/prod1.jpg"),
    ("classic-skull", "Classic Skull", "embroidered", "/images/prod2.jpg"),
    ("wildflower", "Wildflower", "dtf", "/images/prod3.jpg"),
    ("campfire-badge", "Campfire Badge", "embroidered", "/images/prod4.jpg"),
]


def seed(db: Session) -> int:
    created = 0
    for slug, name, kind, image in SAMPLE:
        if db.scalar(select(Product).where(Product.slug == slug)):
            continue
        product = Product(slug=slug, name=name, type=kind, image=image, active=True)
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
