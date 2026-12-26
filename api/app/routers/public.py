from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import COUNTRIES, Settings, get_settings
from app.db import get_db
from app.models import Category, Product, ProductStock
from app.schemas import CategoryOut, DiscountTier, ProductOut, PublicConfig, RangeDays, SiteOut
from app.services import media, orders
from app.services.pricing import get_tiers
from app.services.site import get_site

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/api/v1/config", response_model=PublicConfig)
def public_config(
    settings: Annotated[Settings, Depends(get_settings)], db: Annotated[Session, Depends(get_db)]
) -> PublicConfig:
    site = get_site(db)
    return PublicConfig(
        ready_made_min_qty=settings.ready_made_min_qty,
        ready_made_lead_days=RangeDays(min=site.ready_min_days, max=site.ready_max_days),
        custom_min_qty=site.custom_min_qty,
        custom_lead_days=RangeDays(min=site.custom_min_days, max=site.custom_max_days),
        deposit_percent=site.deposit_percent,
        discount_tiers=_tiers(db),
        countries=COUNTRIES,
        google_client_id=settings.google_client_id,
    )


def _tiers(db: Session) -> list[DiscountTier]:
    return [DiscountTier(min_quantity=m, percent=p) for m, p in get_tiers(db)]


@router.get("/api/v1/site", response_model=SiteOut)
def public_site(db: Annotated[Session, Depends(get_db)]) -> SiteOut:
    # SiteOut lists what is public; ship-from addresses and admin emails are not in it.
    return SiteOut(**get_site(db).model_dump(), discount_tiers=_tiers(db))


@router.get("/api/v1/media/{name}")
def public_media(name: str) -> FileResponse:
    # Names are random and never reused, so browsers may keep pictures for a year.
    return FileResponse(media.find(name), headers={"Cache-Control": "public, max-age=31536000, immutable"})


def _product_out(p: Product, country: str) -> ProductOut:
    stock = {s.country: s.quantity for s in p.stock}
    available_in = [
        c for c in COUNTRIES if p.sold_in(c) and p.price_in(c) is not None and stock.get(c, 0) > 0
    ]
    return ProductOut(
        slug=p.slug,
        name=p.name,
        type=p.type,
        image=p.image,
        price=p.price_in(country) if p.sold_in(country) else None,
        currency=COUNTRIES[country],
        in_stock=stock.get(country, 0) if country in available_in else 0,
        category=p.category.slug if p.category else None,
        description=p.description,
        available=country in available_in,
        available_in=available_in,
    )


def _on_sale(country: str) -> list:
    """Conditions for a product that can be bought in the country right now."""
    uk = country == "UK"
    return [
        Product.active.is_(True),
        (Product.sell_uk if uk else Product.sell_us).is_(True),
        (Product.price_gbp if uk else Product.price_usd).is_not(None),
        ProductStock.country == country,
        ProductStock.quantity > 0,
    ]


@router.get("/api/v1/products", response_model=list[ProductOut])
def list_products(
    db: Annotated[Session, Depends(get_db)],
    country: Annotated[Literal["UK", "US"], Query()] = "UK",
    category: Annotated[str | None, Query(max_length=80)] = None,
    featured: Annotated[bool, Query()] = False,
) -> list[ProductOut]:
    """Ready-made patches that can be bought in the given country. `featured`: home page only."""
    orders.release_stale(db)
    q = (
        select(Product)
        .join(ProductStock, ProductStock.product_id == Product.id)
        .where(*_on_sale(country))
        .options(selectinload(Product.stock), selectinload(Product.category))
        .order_by(Product.id.desc())
    )
    if category:
        q = q.join(Category, Category.id == Product.category_id).where(Category.slug == category)
    if featured:
        q = q.where(Product.featured.is_(True))
    return [_product_out(p, country) for p in db.scalars(q).all()]


@router.get("/api/v1/products/{slug}", response_model=ProductOut)
def get_product(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    country: Annotated[Literal["UK", "US"], Query()] = "UK",
) -> ProductOut:
    """One patch. It is returned even when sold out, so its page (and search ranking) stays alive."""
    orders.release_stale(db)
    p = db.scalar(select(Product).where(Product.slug == slug, Product.active.is_(True)))
    if not p:
        raise HTTPException(status_code=404, detail="This patch is not available.")
    return _product_out(p, country)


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
                *_on_sale(country),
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
