from typing import Annotated, Literal

from fastapi import HTTPException, APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import COUNTRIES, Settings, get_settings
from app.db import get_db
from app.models import Category, Product, ProductStock
from app.services.pricing import get_tiers
from app.schemas import CategoryOut, DiscountTier, ProductOut, PublicConfig, RangeDays

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/api/v1/config", response_model=PublicConfig)
def public_config(
    settings: Annotated[Settings, Depends(get_settings)], db: Annotated[Session, Depends(get_db)]
) -> PublicConfig:
    return PublicConfig(
        ready_made_min_qty=settings.ready_made_min_qty,
        ready_made_lead_days=RangeDays(
            min=settings.ready_made_lead_days[0], max=settings.ready_made_lead_days[1]
        ),
        custom_min_qty=settings.custom_min_qty,
        custom_lead_days=RangeDays(
            min=settings.custom_lead_days[0], max=settings.custom_lead_days[1]
        ),
        deposit_percent=settings.deposit_percent,
        discount_tiers=[
            DiscountTier(min_quantity=m, percent=p) for m, p in get_tiers(db)
        ],
        countries=COUNTRIES,
        google_client_id=settings.google_client_id,
    )


@router.get("/api/v1/products", response_model=list[ProductOut])
def list_products(
    db: Annotated[Session, Depends(get_db)],
    country: Annotated[Literal["UK", "US"], Query()] = "UK",
    category: Annotated[str | None, Query(max_length=80)] = None,
) -> list[ProductOut]:
    """Ready-made patches that have stock in the given country."""
    currency = COUNTRIES[country]
    rows = db.execute(
        select(Product, ProductStock.quantity)
        .join(ProductStock, ProductStock.product_id == Product.id)
        .where(
            Product.active.is_(True),
            ProductStock.country == country,
            ProductStock.quantity > 0,
        )
        .order_by(Product.id)
    ).all()
    if category:
        rows = [r for r in rows if r[0].category and r[0].category.slug == category]
    return [
        ProductOut(
            slug=p.slug,
            name=p.name,
            type=p.type,
            image=p.image,
            price=p.price_gbp if country == "UK" else p.price_usd,
            currency=currency,
            in_stock=qty,
            category=p.category.slug if p.category else None,
        )
        for p, qty in rows
    ]


@router.get("/api/v1/products/{slug}", response_model=ProductOut)
def get_product(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    country: Annotated[Literal["UK", "US"], Query()] = "UK",
) -> ProductOut:
    row = db.execute(
        select(Product, ProductStock.quantity)
        .join(ProductStock, ProductStock.product_id == Product.id)
        .where(
            Product.slug == slug,
            Product.active.is_(True),
            ProductStock.country == country,
            ProductStock.quantity > 0,
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="This patch is not available.")
    p, qty = row
    return ProductOut(
        slug=p.slug,
        name=p.name,
        type=p.type,
        image=p.image,
        price=p.price_gbp if country == "UK" else p.price_usd,
        currency=COUNTRIES[country],
        in_stock=qty,
        category=p.category.slug if p.category else None,
    )


@router.get("/api/v1/categories", response_model=list[CategoryOut])
def list_categories(
    db: Annotated[Session, Depends(get_db)],
    country: Annotated[Literal["UK", "US"], Query()] = "UK",
) -> list[CategoryOut]:
    """Active categories that have at least one patch on sale in the country."""
    counts = dict(
        db.execute(
            select(Product.category_id, func.count(Product.id))
            .join(ProductStock, ProductStock.product_id == Product.id)
            .where(
                Product.active.is_(True),
                ProductStock.country == country,
                ProductStock.quantity > 0,
                Product.category_id.is_not(None),
            )
            .group_by(Product.category_id)
        ).all()
    )
    cats = db.scalars(
        select(Category).where(Category.active.is_(True)).order_by(Category.sort_order, Category.name)
    ).all()
    return [
        CategoryOut(slug=c.slug, name=c.name, description=c.description, count=counts[c.id])
        for c in cats
        if c.id in counts
    ]
