from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import COUNTRIES, DEFAULT_DISCOUNT_TIERS, Settings, get_settings
from app.db import get_db
from app.models import Product, ProductStock
from app.schemas import DiscountTier, ProductOut, PublicConfig, RangeDays

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/api/v1/config", response_model=PublicConfig)
def public_config(settings: Annotated[Settings, Depends(get_settings)]) -> PublicConfig:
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
            DiscountTier(min_quantity=m, percent=p) for m, p in DEFAULT_DISCOUNT_TIERS
        ],
        countries=COUNTRIES,
    )


@router.get("/api/v1/products", response_model=list[ProductOut])
def list_products(
    db: Annotated[Session, Depends(get_db)],
    country: Annotated[Literal["UK", "US"], Query()] = "UK",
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
    return [
        ProductOut(
            slug=p.slug,
            name=p.name,
            type=p.type,
            image=p.image,
            price=p.price_gbp if country == "UK" else p.price_usd,
            currency=currency,
            in_stock=qty,
        )
        for p, qty in rows
    ]
