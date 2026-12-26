import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core import ratelimit
from app.core.config import get_settings
from app.db import Base, get_db
from app.main import app
from app.models import Product
from app.seed import seed
from app.services import mailer
from app.services.payments import CheckoutResult, get_stripe
from app.services.shipping import Label, get_shippo


class FakeStripe:
    def __init__(self):
        self.created = []
        self.expired = []
        self.completed = set()  # sessions Stripe says are already paid

    def create_checkout(self, **kw):
        sid = f"cs_test_{len(self.created) + 1}"
        self.created.append({"id": sid, **kw})
        return CheckoutResult(session_id=sid, url=f"https://stripe.test/pay/{sid}")

    def expire_checkout(self, session_id):
        self.expired.append(session_id)
        return session_id not in self.completed

    def parse_event(self, payload, signature):
        import json

        if signature != "good":
            raise ValueError("bad signature")
        return json.loads(payload)


class FakeShippo:
    def __init__(self):
        self.calls = []
        self.error = None

    def buy_label(self, *, country, ship_to, **extra):
        self.calls.append((country, ship_to, extra))
        if self.error:
            raise self.error
        carrier = "Royal Mail" if country == "UK" else "USPS"
        return Label(carrier, "TRK123", "https://track.test/TRK123", "https://label.test/l.pdf")


@pytest.fixture()
def env(tmp_path, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "admin_emails", "boss@patchneedle.com")
    monkeypatch.setattr(s, "upload_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(s, "secret_key", "test-secret-that-is-at-least-32-characters-long")
    ratelimit.reset()

    sent = []
    monkeypatch.setattr(mailer, "send_mail", lambda to, subject, body, html=None, reply_to=None: sent.append((to, subject, body, html)))

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session() as db:
        seed(db)
        for i, p in enumerate(db.query(Product).order_by(Product.id).all()):
            p.price_gbp = 500 + i * 100  # £5.00 upward
            p.price_usd = 600 + i * 100
        db.commit()

    def override_db():
        with Session() as db:
            yield db

    stripe, shippo = FakeStripe(), FakeShippo()
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_stripe] = lambda: stripe
    app.dependency_overrides[get_shippo] = lambda: shippo

    class Env:
        pass

    e = Env()
    e.sent, e.stripe, e.shippo, e.Session = sent, stripe, shippo, Session
    e.settings = s
    yield e
    app.dependency_overrides.clear()


def last_code(env, email):
    return [m[1][:6] for m in env.sent if m[0] == email and "sign-in code" in m[1]][-1]


def sign_in(env, email="buyer@example.com") -> TestClient:
    c = TestClient(app)
    c.post("/api/v1/auth/request-code", json={"email": email})
    code = last_code(env, email)
    r = c.post("/api/v1/auth/verify-code", json={"email": email, "code": code})
    assert r.status_code == 200, r.text
    return c


@pytest.fixture()
def anon(env):
    return TestClient(app)


@pytest.fixture()
def buyer(env):
    return sign_in(env)


@pytest.fixture()
def admin(env):
    return sign_in(env, "boss@patchneedle.com")
