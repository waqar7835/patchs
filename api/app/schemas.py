from datetime import date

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
    description: str = ""
    available: bool = True  # on sale, priced and in stock in the requested country
    available_in: list[str] = []  # countries where it can be bought now


class SiteOut(BaseModel):
    """Everything the website shows about the business. Managed in the back office."""

    trading_name: str
    legal_name: str
    address: str
    company_number: str
    vat_number: str
    contact_email: str
    phone: str
    whatsapp: str
    logo: str
    icon: str
    returns_policy: str
    retention_policy: str
    legal_updated: date | None
    ready_min_days: int
    ready_max_days: int
    custom_min_qty: int
    custom_min_days: int
    custom_max_days: int
    deposit_percent: int
    discount_tiers: list[DiscountTier]


class CategoryOut(BaseModel):
    slug: str
    name: str
    description: str
    count: int  # products on sale in the requested country
