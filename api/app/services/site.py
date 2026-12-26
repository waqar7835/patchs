"""Business details and rules the admin manages in the back office (one JSON row in `settings`)."""

import json
from datetime import date

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Setting

KEY = "site"
MEDIA_PATTERN = r"^(/api/v1/media/[a-f0-9]{32}\.(png|webp))?$"
LEGAL_FIELDS = ("trading_name", "legal_name", "address", "company_number", "vat_number", "returns_policy", "retention_policy")

# Starting text; the admin edits it in Settings.
RETURNS = (
    "If your order arrives damaged, or is not what you ordered, you can return it within 7 days of delivery. "
    "Contact us with your order number and a photo of the problem, and we will tell you how to send it back.\n\n"
    "This does not take away any rights you have by law as a consumer."
)


class ShipFrom(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(default="", max_length=120)
    street1: str = Field(default="", max_length=200)
    street2: str = Field(default="", max_length=200)
    city: str = Field(default="", max_length=100)
    state: str = Field(default="", max_length=60)
    zip: str = Field(default="", max_length=20)
    email: str = Field(default="", max_length=254)
    phone: str = Field(default="", max_length=40)


class SiteSettings(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    # Brand and business
    trading_name: str = Field(default="Patch Needle", min_length=1, max_length=80)
    legal_name: str = Field(default="", max_length=160)
    address: str = Field(default="", max_length=400)
    company_number: str = Field(default="", max_length=60)
    vat_number: str = Field(default="", max_length=60)
    contact_email: str = Field(default="", max_length=254, pattern=r"^([^@\s]+@[^@\s]+\.[^@\s]{2,})?$")
    phone: str = Field(default="", max_length=40)
    whatsapp: str = Field(default="", max_length=40)
    logo: str = Field(default="", pattern=MEDIA_PATTERN)
    icon: str = Field(default="", pattern=MEDIA_PATTERN)
    # Who gets "new order" and similar emails (comma separated)
    notify_emails: str = Field(default="", max_length=500, pattern=r"^\s*([^@\s,]+@[^@\s,]+\.[^@\s,]{2,}(\s*,\s*|\s*$))*$")

    # Legal pages
    returns_policy: str = Field(default=RETURNS, max_length=8000)
    retention_policy: str = Field(default="", max_length=4000)
    legal_updated: date | None = None

    # Selling rules
    shipping_uk_minor: int = Field(default=399, ge=0, le=1_000_000)
    shipping_us_minor: int = Field(default=499, ge=0, le=1_000_000)
    ready_min_days: int = Field(default=2, ge=0, le=365)
    ready_max_days: int = Field(default=3, ge=0, le=365)
    custom_min_qty: int = Field(default=100, ge=1, le=100_000)
    custom_min_days: int = Field(default=20, ge=1, le=365)
    custom_max_days: int = Field(default=25, ge=1, le=365)
    deposit_percent: int = Field(default=30, ge=1, le=90)  # a balance must remain: it collects the address

    # Shipping labels: each country posts from its own address
    ship_from_uk: ShipFrom = ShipFrom()
    ship_from_us: ShipFrom = ShipFrom()
    patch_weight_g: int = Field(default=10, ge=1, le=5000)
    packaging_weight_g: int = Field(default=40, ge=0, le=20000)
    parcel_length_cm: float = Field(default=20, gt=0, le=200)
    parcel_width_cm: float = Field(default=15, gt=0, le=200)
    parcel_height_cm: float = Field(default=3, gt=0, le=200)

    @model_validator(mode="after")
    def _ranges(self):
        if self.ready_max_days < self.ready_min_days or self.custom_max_days < self.custom_min_days:
            raise ValueError("The longest time must not be shorter than the shortest time.")
        return self

    def shipping_minor(self, country: str) -> int:
        return self.shipping_uk_minor if country == "UK" else self.shipping_us_minor

    def ship_from(self, country: str) -> ShipFrom:
        return self.ship_from_uk if country == "UK" else self.ship_from_us

    def parcel_weight(self, quantity: int) -> int:
        return self.packaging_weight_g + self.patch_weight_g * quantity


def _defaults() -> dict:
    """Values from .env are only the starting point, until the admin saves the settings."""
    s = get_settings()
    out = {
        "shipping_uk_minor": s.shipping_uk_minor,
        "shipping_us_minor": s.shipping_us_minor,
        "ready_min_days": s.ready_made_lead_days[0], "ready_max_days": s.ready_made_lead_days[1],
        "custom_min_qty": s.custom_min_qty,
        "custom_min_days": s.custom_lead_days[0], "custom_max_days": s.custom_lead_days[1],
        "deposit_percent": s.deposit_percent,
    }
    if s.ship_from_street1:
        out["ship_from_uk" if s.ship_from_country == "GB" else "ship_from_us"] = {
            "name": s.ship_from_name, "street1": s.ship_from_street1, "city": s.ship_from_city,
            "zip": s.ship_from_zip, "email": s.ship_from_email, "phone": s.ship_from_phone,
        }
    return out


def get_site(db: Session) -> SiteSettings:
    row = db.get(Setting, KEY)
    return SiteSettings(**{**_defaults(), **(json.loads(row.value) if row else {})})


def save_site(db: Session, new: SiteSettings) -> SiteSettings:
    old = get_site(db)
    changed = any(getattr(old, f) != getattr(new, f) for f in LEGAL_FIELDS)
    new.legal_updated = date.today() if changed else old.legal_updated
    value = new.model_dump_json()
    row = db.get(Setting, KEY)
    if row:
        row.value = value
    else:
        db.add(Setting(key=KEY, value=value))
    db.commit()
    return new


def notify_list(site: SiteSettings) -> list[str]:
    s = get_settings()
    chosen = site.notify_emails or s.contact_email or s.admin_emails
    return [e.strip() for e in chosen.split(",") if e.strip()]
