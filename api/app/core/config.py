from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

# Volume discount for ready-made patches, counted across the whole cart.
# (minimum pieces, percent off). These become admin-editable in a later slice.
DEFAULT_DISCOUNT_TIERS: list[tuple[int, int]] = [
    (1, 10),
    (5, 15),
    (10, 25),
    (25, 35),
    (50, 50),
]

COUNTRIES = {
    "UK": "GBP",
    "US": "USD",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "sqlite:///./patchneedle.db"
    cors_origins: str = "http://localhost:3000"

    # Business rules
    ready_made_min_qty: int = 1
    ready_made_lead_days: tuple[int, int] = (2, 3)
    custom_min_qty: int = 100
    custom_lead_days: tuple[int, int] = (20, 25)
    deposit_percent: int = 30

    # Security / sessions
    secret_key: str = "dev-only-change-me"
    session_days: int = 14
    admin_emails: str = ""  # comma separated; these accounts get admin rights on sign-in
    site_url: str = "http://localhost:3000"

    # Sign-in
    google_client_id: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    contact_email: str = ""  # where new contact messages are emailed (empty = stored only)
    mail_from: str = ""  # empty = the SMTP_USER mailbox (many providers refuse any other sender)

    # Payments / shipping (empty = feature reports "not configured")
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    shippo_api_key: str = ""
    # Flat shipping per country in minor units. Placeholder until confirmed.
    shipping_uk_minor: int = 399
    shipping_us_minor: int = 499
    ship_from_name: str = "Patch Needle"
    ship_from_street1: str = ""
    ship_from_city: str = ""
    ship_from_zip: str = ""
    ship_from_country: str = "GB"
    ship_from_email: str = ""
    ship_from_phone: str = ""
    parcel_length_cm: float = 20
    parcel_width_cm: float = 15
    parcel_height_cm: float = 3
    parcel_weight_g: float = 150

    # Uploads
    upload_dir: str = "./uploads"
    max_upload_mb: int = 25

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    def shipping_minor(self, country: str) -> int:
        return self.shipping_uk_minor if country == "UK" else self.shipping_us_minor

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


def discount_percent(quantity: int, tiers: list[tuple[int, int]] | None = None) -> int:
    """Percent off for a cart holding `quantity` ready-made pieces in total."""
    best = 0
    for minimum, percent in sorted(tiers or DEFAULT_DISCOUNT_TIERS):
        if quantity >= minimum:
            best = percent
    return best
