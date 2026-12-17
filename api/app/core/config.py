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
