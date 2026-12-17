import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.config import discount_percent
from app.db import Base, get_db
from app.main import app
from app.models import Product, ProductStock
from app.seed import seed


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session() as db:
        seed(db)

    def override():
        with Session() as db:
            yield db

    app.dependency_overrides[get_db] = override
    yield client_with(app, Session)
    app.dependency_overrides.clear()


def client_with(app, session_factory):
    c = TestClient(app)
    c.session_factory = session_factory
    return c


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_config_has_business_rules(client):
    data = client.get("/api/v1/config").json()
    assert data["custom_min_qty"] == 100
    assert data["deposit_percent"] == 30
    assert data["custom_lead_days"] == {"min": 20, "max": 25}
    assert [t["percent"] for t in data["discount_tiers"]] == [10, 15, 25, 35, 50]
    assert data["countries"] == {"UK": "GBP", "US": "USD"}


@pytest.mark.parametrize(
    "qty,expected",
    [(0, 0), (1, 10), (4, 10), (5, 15), (9, 15), (10, 25), (24, 25), (25, 35), (49, 35), (50, 50), (500, 50)],
)
def test_discount_tiers(qty, expected):
    assert discount_percent(qty) == expected


def test_products_listed_per_country(client):
    uk = client.get("/api/v1/products", params={"country": "UK"}).json()
    assert len(uk) == 4
    assert uk[0]["currency"] == "GBP"
    us = client.get("/api/v1/products", params={"country": "US"}).json()
    assert us[0]["currency"] == "USD"


def test_product_without_stock_in_country_is_hidden(client):
    with client.session_factory() as db:
        p = db.query(Product).filter_by(slug="wildflower").one()
        stock = db.query(ProductStock).filter_by(product_id=p.id, country="US").one()
        stock.quantity = 0
        db.commit()
    us = client.get("/api/v1/products", params={"country": "US"}).json()
    assert "wildflower" not in [p["slug"] for p in us]
    uk = client.get("/api/v1/products", params={"country": "UK"}).json()
    assert "wildflower" in [p["slug"] for p in uk]


def test_unknown_country_rejected(client):
    assert client.get("/api/v1/products", params={"country": "FR"}).status_code == 422
