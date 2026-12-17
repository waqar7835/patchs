from pydantic import BaseModel


class DiscountTier(BaseModel):
    min_quantity: int
    percent: int


class RangeDays(BaseModel):
    min: int
    max: int


class PublicConfig(BaseModel):
    ready_made_min_qty: int
    ready_made_lead_days: RangeDays
    custom_min_qty: int
    custom_lead_days: RangeDays
    deposit_percent: int
    discount_tiers: list[DiscountTier]
    countries: dict[str, str]
    google_client_id: str = ""


class ProductOut(BaseModel):
    slug: str
    name: str
    type: str
    image: str
    price: int | None  # minor units in the requested country's currency
    currency: str
    in_stock: int
    category: str | None = None  # category slug


class CategoryOut(BaseModel):
    slug: str
    name: str
    description: str
    count: int  # products on sale in the requested country
