"""Admin-managed products, settings and pictures; stock holding; payment edge cases; emails."""

import io
import json
from datetime import timedelta

import pytest
from PIL import Image

from app.models import Order
from app.services.shipping import LabelUncertain, ShippingError
from tests.conftest import sign_in

ADDRESS = {"line1": "1 High St", "city": "Leeds", "postal_code": "LS1 1AA", "country": "GB"}


def event(client, session_id, kind="checkout.session.completed", **extra):
    # The shape newer Stripe versions send: the address sits under collected_information.
    obj = {"id": session_id, "payment_status": "paid",
           "collected_information": {"shipping_details": {"name": "Sam", "address": ADDRESS}}, **extra}
    r = client.post("/api/v1/webhooks/stripe", content=json.dumps({"type": kind, "data": {"object": obj}}),
                    headers={"stripe-signature": "good"})
    assert r.status_code == 200, r.text


def buy(client, slug="mountain-explorer", qty=1, country="UK", **extra):
    return client.post("/api/v1/orders/checkout", json={"country": country, "items": [{"slug": slug, "quantity": qty}], **extra})


def stock(admin, slug="mountain-explorer", country="UK"):
    return next(p for p in admin.get("/api/v1/admin/products").json() if p["slug"] == slug)["stock"][country]


def quoted(buyer, admin):
    n = buyer.post("/api/v1/requests", data={"type": "dtf", "quantity": "100"}).json()["number"]
    admin.post(f"/api/v1/admin/requests/{n}/quote", json={"total": 100000})
    return n


def png(size=(40, 20), mode="RGB", fmt="PNG"):
    out = io.BytesIO()
    Image.new(mode, size, "red").save(out, fmt)
    return out.getvalue()


# ------------------------------------------------------------------ products

def test_product_sold_only_in_chosen_country(admin, anon):
    new = {"slug": "uk-only", "name": "UK only", "type": "dtf", "image": "/images/a.jpg", "description": "Hi",
           "price_gbp": 500, "price_usd": 600, "sell_us": False, "featured": True, "stock_uk": 5, "stock_us": 5}
    assert admin.post("/api/v1/admin/products", json=new).status_code == 201

    def slugs(**params):
        return [p["slug"] for p in anon.get("/api/v1/products", params=params).json()]

    assert "uk-only" in slugs(country="UK") and "uk-only" not in slugs(country="US")
    assert "uk-only" in slugs(country="UK", featured=True) and "uk-only" not in slugs(country="US", featured=True)
    us = anon.get("/api/v1/products/uk-only", params={"country": "US"}).json()
    assert us["available"] is False and us["price"] is None and us["available_in"] == ["UK"]
    r = anon.post("/api/v1/cart/price", json={"country": "US", "items": [{"slug": "uk-only", "quantity": 1}]})
    assert r.status_code == 422 and "the USA" in r.json()["detail"]


def test_only_promoted_products_are_featured(admin, anon):
    rows = admin.get("/api/v1/admin/products").json()
    for p in rows[1:]:
        admin.patch(f"/api/v1/admin/products/{p['id']}", json={"featured": False})
    assert [p["slug"] for p in anon.get("/api/v1/products", params={"featured": True}).json()] == [rows[0]["slug"]]


def test_unpriced_product_is_not_listed(admin, anon):
    p = admin.get("/api/v1/admin/products").json()[0]
    assert admin.patch(f"/api/v1/admin/products/{p['id']}", json={"price_gbp": None}).status_code == 200
    assert p["slug"] not in [x["slug"] for x in anon.get("/api/v1/products").json()]


def test_product_patch_rejects_empty_and_outside_images(admin):
    p = admin.get("/api/v1/admin/products").json()[0]
    for bad in ({"name": None}, {"image": "https://evil.example/x.png"}, {"image": "/api/v1/media/../../x.png"}, {"active": None}):
        assert admin.patch(f"/api/v1/admin/products/{p['id']}", json=bad).status_code == 422


# ------------------------------------------------------------------ pictures and settings

@pytest.mark.parametrize("kind,ext", [("product", "webp"), ("logo", "png"), ("icon", "png")])
def test_upload_picture(admin, anon, kind, ext):
    r = admin.post("/api/v1/admin/media", data={"kind": kind}, files={"file": ("a.jpg", png(fmt="JPEG"), "image/jpeg")})
    assert r.status_code == 201 and r.json()["url"].endswith(ext)
    got = anon.get(r.json()["url"])
    assert got.status_code == 200 and got.headers["content-type"] == f"image/{ext}"
    assert "immutable" in got.headers["cache-control"]
    if kind == "icon":
        assert Image.open(io.BytesIO(got.content)).size == (512, 512)


@pytest.mark.parametrize("kind,size", [("logo", (200, 100)), ("icon", (512, 512))])
def test_upload_trims_empty_border(admin, anon, kind, size):
    img = Image.new("RGBA", (400, 400), (0, 0, 0, 0))
    img.paste((212, 83, 30, 255), (100, 150, 300, 250))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    r = admin.post("/api/v1/admin/media", data={"kind": kind}, files={"file": ("a.png", buf.getvalue(), "image/png")})
    got = Image.open(io.BytesIO(anon.get(r.json()["url"]).content))
    assert got.size == size
    left, _, right, _ = got.convert("RGBA").getchannel("A").getbbox()
    assert (left, right) == (0, size[0])


def test_upload_picture_rules(admin, buyer, anon):
    svg = b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"
    for data in (svg, b"", b"\x89PNG broken"):
        assert admin.post("/api/v1/admin/media", data={"kind": "logo"}, files={"file": ("a.png", data)}).status_code == 422
    assert buyer.post("/api/v1/admin/media", data={"kind": "logo"}, files={"file": ("a.png", png())}).status_code == 403
    assert anon.get("/api/v1/media/..%2F..%2Fsecret.png").status_code == 404


def test_customer_artwork_is_not_public(env, buyer, anon):
    buyer.post("/api/v1/requests", data={"type": "dtf", "quantity": "100"}, files={"artwork": ("a.png", png())})
    from app.models import CustomRequest
    with env.Session() as db:
        name = db.query(CustomRequest).one().artwork_file
    assert anon.get(f"/api/v1/media/{name}").status_code == 404


def test_settings_saved_and_shown(env, admin, buyer, anon):
    s = admin.get("/api/v1/admin/settings").json()
    s.update(trading_name="Needle Co", legal_name="Needle Ltd", address="1 Mill Rd", deposit_percent=40, custom_min_qty=50,
             shipping_uk_minor=250, notify_emails="ops@needle.test, two@needle.test")
    s["ship_from_uk"]["street1"] = "Secret warehouse"
    assert admin.put("/api/v1/admin/settings", json=s).status_code == 200
    public = anon.get("/api/v1/site")
    assert public.json()["trading_name"] == "Needle Co" and public.json()["legal_updated"]
    assert "Secret warehouse" not in public.text and "ops@needle.test" not in public.text
    priced = anon.post("/api/v1/cart/price", json={"country": "UK", "items": [{"slug": "wildflower", "quantity": 1}]}).json()
    assert priced["shipping"] == 250
    r = buyer.post("/api/v1/requests", data={"type": "dtf", "quantity": "50"})
    assert r.status_code == 201
    assert {"ops@needle.test", "two@needle.test"} <= {m[0] for m in env.sent}
    q = admin.post(f"/api/v1/admin/requests/{r.json()['number']}/quote", json={"total": 1000})
    assert q.json()["deposit"] == 400
    assert buyer.put("/api/v1/admin/settings", json=s).status_code == 403


def test_settings_validation(admin):
    s = admin.get("/api/v1/admin/settings").json()
    for bad in ({"logo": "https://evil.example/x.png"}, {"contact_email": "nope"}, {"notify_emails": "a@b.co, nope"},
                {"custom_min_days": 30, "custom_max_days": 10}, {"trading_name": " "}):
        assert admin.put("/api/v1/admin/settings", json={**s, **bad}).status_code == 422, bad


def test_admin_removed_from_list_loses_access_at_once(env, admin, monkeypatch):
    monkeypatch.setattr(env.settings, "admin_emails", "someone@else.com")
    assert admin.get("/api/v1/admin/products").status_code == 403


def test_status_never_leaks_keys(env, admin, monkeypatch):
    monkeypatch.setattr(env.settings, "stripe_secret_key", "sk_test_SECRET")
    r = admin.get("/api/v1/admin/status")
    assert r.json()["stripe"] is True and r.json()["stripe_test_mode"] is True and "SECRET" not in r.text


# ------------------------------------------------------------------ stock

def test_last_patches_cannot_be_sold_twice(env, admin, buyer):
    other = sign_in(env, "b@example.com")
    assert buy(buyer, qty=60).status_code == 200
    assert stock(admin) == 40
    assert buy(other, qty=60).status_code == 422
    assert buy(other, qty=40).status_code == 200


def test_new_checkout_replaces_the_old_one(env, admin, buyer):
    buy(buyer, qty=100)
    # own hold does not block the customer's cart
    r = buyer.post("/api/v1/cart/price", json={"country": "UK", "items": [{"slug": "mountain-explorer", "quantity": 100}]})
    assert r.status_code == 200
    assert buy(buyer, qty=100).status_code == 200
    assert env.stripe.expired == ["cs_test_1"] and stock(admin) == 0


def test_already_paid_checkout_is_not_released(env, admin, buyer, anon):
    buy(buyer, qty=10)
    env.stripe.completed.add("cs_test_1")  # paid, but the webhook has not arrived yet
    buy(buyer, qty=5)
    assert stock(admin) == 85
    event(anon, "cs_test_1")
    assert stock(admin) == 85 and [o["quantity"] for o in buyer.get("/api/v1/orders").json()] == [10]


def test_expired_checkout_gives_stock_back_once(admin, buyer, anon):
    buy(buyer, qty=10)
    event(anon, "cs_test_1", kind="checkout.session.expired")
    event(anon, "cs_test_1", kind="checkout.session.expired")
    assert stock(admin) == 100
    assert buyer.get("/api/v1/orders").json() == []


def test_unpaid_checkout_times_out_without_a_webhook(env, admin, buyer, anon):
    buy(buyer, qty=10)
    with env.Session() as db:
        o = db.query(Order).one()
        o.created_at -= timedelta(hours=1)
        db.commit()
    anon.get("/api/v1/products")
    assert stock(admin) == 100


def test_late_payment_is_kept_and_flagged_when_sold_out(env, admin, buyer, anon):
    number = buy(buyer, qty=60).json()["number"]
    event(anon, "cs_test_1", kind="checkout.session.expired")
    buy(sign_in(env, "b@example.com"), qty=60)
    event(anon, "cs_test_1", metadata={"kind": "order", "number": number})
    row = next(o for o in admin.get("/api/v1/admin/orders").json() if o["number"] == number)
    assert row["status"] == "paid" and "not enough stock" in row["payment_note"] and stock(admin) == 40


def test_failed_stripe_call_gives_stock_back(env, admin, buyer, monkeypatch):
    from app.services.payments import PaymentError

    def fail(**kw):
        raise PaymentError("Try again")

    monkeypatch.setattr(env.stripe, "create_checkout", fail)
    assert buy(buyer, qty=10).status_code == 502
    assert stock(admin) == 100


def test_buy_now_leaves_the_cart_alone(env, buyer):
    buy(buyer, buy_now=True, qty=2)
    buy(buyer)
    now, cart = env.stripe.created
    assert "cart=1" not in now["success_path"] and now["cancel_path"] == "/cart?buy=mountain-explorer&qty=2"
    assert "cart=1" in cart["success_path"] and cart["cancel_path"] == "/cart"


# ------------------------------------------------------------------ custom request payments

def test_reopening_the_deposit_closes_the_old_page(env, admin, buyer, anon):
    n = quoted(buyer, admin)
    buyer.post(f"/api/v1/requests/{n}/approve")
    buyer.post(f"/api/v1/requests/{n}/approve")
    assert env.stripe.expired == ["cs_test_1"]
    # even if the old page was paid, the payment is matched by its request number
    event(anon, "cs_test_1", metadata={"kind": "deposit", "number": n})
    assert buyer.get(f"/api/v1/requests/{n}").json()["status"] == "deposit_paid"
    event(anon, "cs_test_2", metadata={"kind": "deposit", "number": n})
    event(anon, "cs_test_2", metadata={"kind": "deposit", "number": n})
    note = admin.get("/api/v1/admin/requests").json()[0]["payment_note"]
    assert note.count("cs_test_2") == 1 and "second time" in note


def test_cancel_closes_payment_or_waits_for_it(env, admin, buyer, anon):
    n = quoted(buyer, admin)
    buyer.post(f"/api/v1/requests/{n}/approve")
    env.stripe.completed.add("cs_test_1")
    assert buyer.post(f"/api/v1/requests/{n}/cancel").status_code == 409
    env.stripe.completed.clear()
    assert buyer.post(f"/api/v1/requests/{n}/cancel").status_code == 200
    event(anon, "cs_test_1")
    assert "cancelled" in admin.get("/api/v1/admin/requests").json()[0]["payment_note"]
    assert any(m[0] == "boss@patchneedle.com" and "Check a payment" in m[1] for m in env.sent)


# ------------------------------------------------------------------ shipping

def _paid(buyer, anon, qty=5):
    n = buy(buyer, qty=qty).json()["number"]
    event(anon, "cs_test_1")
    return n


def test_label_weight_and_link(env, admin, buyer, anon):
    n = _paid(buyer, anon)
    assert admin.get("/api/v1/admin/orders").json()[0]["suggested_weight_g"] == 90
    admin.post(f"/api/v1/admin/orders/{n}/pack")
    assert env.shippo.calls[0][2]["weight_g"] == 90
    assert admin.get("/api/v1/admin/orders").json()[0]["label_url"] == "https://label.test/l.pdf"
    assert "label_url" not in buyer.get(f"/api/v1/orders/{n}").json()


def test_failed_label_can_be_retried_but_uncertain_one_cannot(env, admin, buyer, anon):
    n = _paid(buyer, anon)
    env.shippo.error = ShippingError("no rates")
    assert admin.post(f"/api/v1/admin/orders/{n}/pack").status_code == 502
    env.shippo.error = LabelUncertain("no answer")
    assert admin.post(f"/api/v1/admin/orders/{n}/pack").status_code == 502
    env.shippo.error = None
    assert admin.post(f"/api/v1/admin/orders/{n}/pack").status_code == 409  # might buy a second label
    by_hand = {"carrier": "Royal Mail", "tracking_number": "AB1", "tracking_url": "https://track.test/AB1"}
    assert admin.post(f"/api/v1/admin/orders/{n}/pack", json=by_hand).status_code == 200
    assert len(env.shippo.calls) == 2 and buyer.get(f"/api/v1/orders/{n}").json()["tracking_number"] == "AB1"


def test_tracking_link_must_be_a_web_address(admin, buyer, anon):
    n = _paid(buyer, anon)
    bad = {"carrier": "X", "tracking_url": "javascript:alert(1)"}
    assert admin.post(f"/api/v1/admin/orders/{n}/pack", json=bad).status_code == 422


# ------------------------------------------------------------------ emails

def test_every_step_sends_a_branded_email(env, admin, buyer, anon):
    def subjects(to):
        return [m[1] for m in env.sent if m[0] == to]

    n = _paid(buyer, anon)
    admin.post(f"/api/v1/admin/orders/{n}/pack")
    r = quoted(buyer, admin)
    buyer.post(f"/api/v1/requests/{r}/approve")
    event(anon, env.stripe.created[-1]["id"])
    for step in ("in_production", "ready", "balance_due"):
        admin.post(f"/api/v1/admin/requests/{r}/advance", json={"to": step})
    buyer.post(f"/api/v1/requests/{r}/pay-balance")
    event(anon, env.stripe.created[-1]["id"])
    admin.post(f"/api/v1/admin/requests/{r}/ship")
    assert subjects("buyer@example.com")[1:] == [
        f"Order {n} confirmed", f"Your order {n} is on its way", f"We received your request {r}", f"Your quote {r} is ready",
        f"Deposit received for {r}", f"Your patches {r} are ready", f"Balance received for {r}", f"Your order {r} is on its way",
    ]
    assert len(subjects("boss@patchneedle.com")) == 5  # sign-in code, order, request, deposit, balance
    for _, _, text, html in env.sent:
        assert "#d4531e" in html and "/images/logo.png" in html and "Patch Needle" in text


def test_email_escapes_what_people_type(env, anon):
    anon.post("/api/v1/contact", json={"name": "<b>Eve</b>", "email": "e@example.com", "message": "<script>x</script>"})
    html = env.sent[-1][3]
    assert "<script>" not in html and "<b>Eve" not in html and "&lt;script&gt;" in html


def test_code_email_failure_is_reported(env, anon, monkeypatch):
    from app.services import mailer

    def fail(*a, **kw):
        raise OSError("down")

    monkeypatch.setattr(mailer, "send_mail", fail)
    r = anon.post("/api/v1/auth/request-code", json={"email": "a@example.com"})
    assert r.status_code == 502 and "could not send" in r.json()["detail"]
