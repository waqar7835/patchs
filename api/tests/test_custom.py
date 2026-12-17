import io
import json

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def _create(buyer, qty=100, filename="art.png", data=PNG, **extra):
    form = {"type": "embroidered", "quantity": str(qty), "country": "UK", "width_mm": "75", **extra}
    files = {"artwork": (filename, io.BytesIO(data), "application/octet-stream")} if filename else None
    return buyer.post("/api/v1/requests", data=form, files=files)


def _webhook(client, sid, address=None):
    obj = {"id": sid, "payment_status": "paid"}
    if address:
        obj["shipping_details"] = {"name": "Sam", "address": address}
    return client.post(
        "/api/v1/webhooks/stripe",
        content=json.dumps({"type": "checkout.session.completed", "data": {"object": obj}}),
        headers={"stripe-signature": "good"},
    )


def test_minimum_quantity_enforced(buyer):
    r = _create(buyer, qty=99)
    assert r.status_code == 422 and "100" in r.json()["detail"]


def test_requires_login(anon):
    r = anon.post("/api/v1/requests", data={"type": "dtf", "quantity": "100"})
    assert r.status_code == 401


def test_upload_rules(buyer):
    assert _create(buyer, filename="x.exe", data=b"MZ").status_code == 422
    assert _create(buyer, filename="fake.png", data=b"not a png").status_code == 422
    assert _create(buyer, filename="e.png", data=b"").status_code == 422
    assert _create(buyer, filename=None).status_code == 201  # artwork is optional


def test_upload_size_limit(env, buyer, monkeypatch):
    monkeypatch.setattr(env.settings, "max_upload_mb", 1)
    big = PNG + b"0" * (1024 * 1024 + 10)
    assert _create(buyer, data=big).status_code == 413


def test_full_custom_flow(env, buyer, admin, anon):
    created = _create(buyer, notes="gold border")
    assert created.status_code == 201
    num = created.json()["number"]
    assert created.json()["status"] == "submitted"

    # can't pay before there is a quote
    assert buyer.post(f"/api/v1/requests/{num}/approve").status_code == 409

    q = admin.post(f"/api/v1/admin/requests/{num}/quote", json={"total": 100000, "note": "Thread colours matched"})
    assert q.json()["deposit"] == 30000 and q.json()["balance"] == 70000 and q.json()["status"] == "quoted"
    assert any("quote" in m[1].lower() for m in env.sent)

    a = buyer.post(f"/api/v1/requests/{num}/approve")
    assert a.status_code == 200
    dep = env.stripe.created[-1]
    assert dep["lines"][0]["unit_amount"] == 30000 and dep["collect_shipping_country"] is None
    assert buyer.get(f"/api/v1/requests/{num}").json()["status"] == "approved"

    _webhook(anon, dep["id"])
    assert buyer.get(f"/api/v1/requests/{num}").json()["status"] == "deposit_paid"

    for step in ("in_production", "ready", "balance_due"):
        assert admin.post(f"/api/v1/admin/requests/{num}/advance", json={"to": step}).status_code == 200
    # skipping or repeating steps is refused
    assert admin.post(f"/api/v1/admin/requests/{num}/advance", json={"to": "ready"}).status_code == 409
    # cannot ship before the balance is paid
    assert admin.post(f"/api/v1/admin/requests/{num}/ship").status_code == 409

    assert buyer.post(f"/api/v1/requests/{num}/pay-balance").status_code == 200
    bal = env.stripe.created[-1]
    assert bal["lines"][0]["unit_amount"] == 70000 and bal["collect_shipping_country"] == "GB"
    _webhook(anon, bal["id"], {"line1": "9 Mill Rd", "city": "Bath", "postal_code": "BA1 1AA", "country": "GB"})
    assert buyer.get(f"/api/v1/requests/{num}").json()["status"] == "balance_paid"

    shipped = admin.post(f"/api/v1/admin/requests/{num}/ship")
    assert shipped.status_code == 200 and shipped.json()["tracking_number"] == "TRK123"
    assert env.shippo.calls[-1][1]["postal_code"] == "BA1 1AA"
    assert buyer.get(f"/api/v1/requests/{num}").json()["status"] == "shipped"


def test_deposit_webhook_replay_is_harmless(env, buyer, admin, anon):
    num = _create(buyer).json()["number"]
    admin.post(f"/api/v1/admin/requests/{num}/quote", json={"total": 50000})
    buyer.post(f"/api/v1/requests/{num}/approve")
    sid = env.stripe.created[-1]["id"]
    _webhook(anon, sid)
    admin.post(f"/api/v1/admin/requests/{num}/advance", json={"to": "in_production"})
    _webhook(anon, sid)  # replay must not roll the status back
    assert buyer.get(f"/api/v1/requests/{num}").json()["status"] == "in_production"


def test_requests_are_private_and_cancel_rules(env, buyer, admin):
    from tests.conftest import sign_in

    num = _create(buyer).json()["number"]
    other = sign_in(env, "other@example.com")
    assert other.get(f"/api/v1/requests/{num}").status_code == 404
    assert other.get(f"/api/v1/requests/{num}/artwork").status_code == 404
    assert buyer.post(f"/api/v1/requests/{num}/cancel").json()["status"] == "cancelled"
    assert admin.post(f"/api/v1/admin/requests/{num}/quote", json={"total": 1000}).status_code == 409


def test_artwork_download(env, buyer, admin):
    num = _create(buyer).json()["number"]
    r = admin.get(f"/api/v1/admin/requests/{num}/artwork")
    assert r.status_code == 200 and r.content == PNG
    assert r.headers["content-type"] == "application/octet-stream"
    assert buyer.get(f"/api/v1/requests/{num}/artwork").status_code == 200


def test_admin_lists_requests_with_email(buyer, admin):
    _create(buyer)
    rows = admin.get("/api/v1/admin/requests").json()
    assert rows[0]["customer_email"] == "buyer@example.com"
