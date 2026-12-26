import json


def _slug(admin, i=0):
    return admin.get("/api/v1/admin/products").json()[i]


def test_admin_catalog_and_stock(admin):
    p = _slug(admin)
    r = admin.patch(f"/api/v1/admin/products/{p['id']}", json={"price_gbp": 750})
    assert r.json()["price_gbp"] == 750
    r = admin.put(f"/api/v1/admin/products/{p['id']}/stock", json={"country": "US", "quantity": 0})
    assert r.json()["stock"] == {"UK": 100, "US": 0}
    created = admin.post("/api/v1/admin/products", json={"slug": "new-one", "name": "New One", "type": "dtf", "image": "/images/x.jpg", "price_gbp": 400})
    assert created.status_code == 201 and created.json()["stock"] == {"UK": 0, "US": 0}
    assert admin.post("/api/v1/admin/products", json={"slug": "new-one", "name": "X", "type": "dtf", "image": "/images/a.jpg"}).status_code == 409
    assert admin.post("/api/v1/admin/products", json={"slug": "Bad Slug", "name": "X", "type": "dtf", "image": "/images/a.jpg"}).status_code == 422


def test_discount_settings_validation_and_effect(admin, anon):
    assert admin.put("/api/v1/admin/discounts", json={"tiers": [[1, 10], [5, 5]]}).status_code == 422
    assert admin.put("/api/v1/admin/discounts", json={"tiers": [[1, 10], [1, 20]]}).status_code == 422
    assert admin.put("/api/v1/admin/discounts", json={"tiers": [[1, 12], [3, 20]]}).status_code == 200
    cfg = anon.get("/api/v1/config").json()
    assert [t["percent"] for t in cfg["discount_tiers"]] == [12, 20]
    r = anon.post("/api/v1/cart/price", json={"country": "UK", "items": [{"slug": "mountain-explorer", "quantity": 3}]})
    assert r.json()["discount_percent"] == 20


def test_cart_discount_counts_all_designs(anon):
    items = [{"slug": "mountain-explorer", "quantity": 3}, {"slug": "classic-skull", "quantity": 2}]
    r = anon.post("/api/v1/cart/price", json={"country": "UK", "items": items}).json()
    # 3 x 500 + 2 x 600 = 2700; 5 pieces in total -> 15% off
    assert r["subtotal"] == 2700 and r["discount_percent"] == 15 and r["discount"] == 405
    assert r["total"] == 2700 - 405 + 399


def test_cart_errors(anon):
    bad = anon.post("/api/v1/cart/price", json={"country": "UK", "items": [{"slug": "nope", "quantity": 1}]})
    assert bad.status_code == 422
    too_many = anon.post("/api/v1/cart/price", json={"country": "UK", "items": [{"slug": "wildflower", "quantity": 101}]})
    assert too_many.status_code == 422 and "in stock" in too_many.json()["detail"]
    assert anon.post("/api/v1/cart/price", json={"country": "FR", "items": [{"slug": "wildflower", "quantity": 1}]}).status_code == 422


def test_unpriced_product_cannot_be_bought(env, admin, anon):
    p = admin.post("/api/v1/admin/products", json={"slug": "free", "name": "Free", "type": "dtf", "image": "/images/a.jpg"}).json()
    admin.put(f"/api/v1/admin/products/{p['id']}/stock", json={"country": "UK", "quantity": 5})
    r = anon.post("/api/v1/cart/price", json={"country": "UK", "items": [{"slug": "free", "quantity": 1}]})
    assert r.status_code == 422 and "no price" in r.json()["detail"]


def _checkout(buyer, env, qty=5):
    r = buyer.post("/api/v1/orders/checkout", json={"country": "UK", "items": [{"slug": "mountain-explorer", "quantity": qty}]})
    assert r.status_code == 200, r.text
    return r.json()


def _webhook(client, session_id, address=None, kind_ok=True):
    obj = {
        "id": session_id,
        "payment_status": "paid" if kind_ok else "unpaid",
        "shipping_details": {
            "name": "Sam Buyer",
            "address": address or {"line1": "1 High St", "city": "Leeds", "postal_code": "LS1 1AA", "country": "GB"},
        },
    }
    body = json.dumps({"type": "checkout.session.completed", "data": {"object": obj}})
    return client.post("/api/v1/webhooks/stripe", content=body, headers={"stripe-signature": "good"})


def test_checkout_requires_login(anon):
    r = anon.post("/api/v1/orders/checkout", json={"country": "UK", "items": [{"slug": "wildflower", "quantity": 1}]})
    assert r.status_code == 401


def test_full_ready_made_flow(env, buyer, admin, anon):
    out = _checkout(buyer, env)
    sent = env.stripe.created[0]
    # 5 x £5.00 = 2500, 15% off = 375, shipping 399
    assert sent["lines"][0]["unit_amount"] == 2125 and sent["lines"][1]["unit_amount"] == 399
    assert sent["collect_shipping_country"] == "GB" and sent["currency"] == "GBP"
    # not paid yet: hidden from the customer's list, stock untouched
    assert buyer.get("/api/v1/orders").json() == []

    assert _webhook(anon, "cs_test_1").status_code == 200
    orders = buyer.get("/api/v1/orders").json()
    assert orders[0]["status"] == "paid" and orders[0]["total"] == 2125 + 399
    products = anon.get("/api/v1/products", params={"country": "UK"}).json()
    assert next(p for p in products if p["slug"] == "mountain-explorer")["in_stock"] == 95
    # replayed webhook must not take stock twice
    _webhook(anon, "cs_test_1")
    products = anon.get("/api/v1/products", params={"country": "UK"}).json()
    assert next(p for p in products if p["slug"] == "mountain-explorer")["in_stock"] == 95

    packed = admin.post(f"/api/v1/admin/orders/{out['number']}/pack")
    assert packed.status_code == 200 and packed.json()["tracking_number"] == "TRK123"
    assert env.shippo.calls[0][0] == "UK" and env.shippo.calls[0][1]["postal_code"] == "LS1 1AA"
    assert any("on its way" in m[1] for m in env.sent)
    assert admin.post(f"/api/v1/admin/orders/{out['number']}/pack").status_code == 409
    assert buyer.get(f"/api/v1/orders/{out['number']}").json()["tracking_url"] == "https://track.test/TRK123"
    assert admin.post(f"/api/v1/admin/orders/{out['number']}/delivered").json()["status"] == "delivered"


def test_orders_are_private(env, buyer):
    out = _checkout(buyer, env)
    from tests.conftest import sign_in

    other = sign_in(env, "other@example.com")
    assert other.get(f"/api/v1/orders/{out['number']}").status_code == 404


def test_webhook_rejects_bad_signature_and_unpaid(env, buyer, anon):
    _checkout(buyer, env)
    bad = anon.post("/api/v1/webhooks/stripe", content="{}", headers={"stripe-signature": "forged"})
    assert bad.status_code == 400
    _webhook(anon, "cs_test_1", kind_ok=False)
    assert buyer.get("/api/v1/orders").json() == []


def test_pack_requires_paid_order(env, buyer, admin):
    out = _checkout(buyer, env)
    assert admin.post(f"/api/v1/admin/orders/{out['number']}/pack").status_code == 409


def test_categories_filter_and_admin_management(env, admin, anon):
    cats = anon.get("/api/v1/categories", params={"country": "UK"}).json()
    assert [c["slug"] for c in cats] == ["outdoors", "skulls-and-biker", "floral"]
    assert cats[0]["count"] == 2

    only = anon.get("/api/v1/products", params={"country": "UK", "category": "outdoors"}).json()
    assert {p["slug"] for p in only} == {"mountain-explorer", "campfire-badge"}
    assert only[0]["category"] == "outdoors"

    # empty and inactive categories disappear from the shop
    new = admin.post("/api/v1/admin/categories", json={"slug": "animals", "name": "Animals"}).json()
    assert "animals" not in [c["slug"] for c in anon.get("/api/v1/categories").json()]
    p = admin.get("/api/v1/admin/products").json()[0]
    admin.patch(f"/api/v1/admin/products/{p['id']}", json={"category_id": new["id"]})
    assert "animals" in [c["slug"] for c in anon.get("/api/v1/categories").json()]
    admin.patch(f"/api/v1/admin/categories/{new['id']}", json={"active": False})
    assert "animals" not in [c["slug"] for c in anon.get("/api/v1/categories").json()]

    assert admin.post("/api/v1/admin/categories", json={"slug": "animals", "name": "Dup"}).status_code == 409
    assert admin.patch(f"/api/v1/admin/products/{p['id']}", json={"category_id": 9999}).status_code == 422
    assert admin.delete(f"/api/v1/admin/categories/{new['id']}").status_code == 204
    assert admin.get("/api/v1/admin/products").json()[0]["category_id"] is None


def test_category_endpoints_need_admin(buyer):
    assert buyer.post("/api/v1/admin/categories", json={"slug": "x", "name": "X"}).status_code == 403


def test_single_product_endpoint(admin, anon):
    r = anon.get("/api/v1/products/mountain-explorer", params={"country": "UK"})
    assert r.status_code == 200 and r.json()["price"] == 500 and r.json()["category"] == "outdoors"
    p = admin.get("/api/v1/admin/products").json()[0]
    admin.put(f"/api/v1/admin/products/{p['id']}/stock", json={"country": "US", "quantity": 0})
    # sold out somewhere: the page stays up (good for search), but it cannot be bought there
    gone = anon.get("/api/v1/products/" + p["slug"], params={"country": "US"})
    assert gone.status_code == 200 and gone.json()["available"] is False and gone.json()["available_in"] == ["UK"]
    admin.patch(f"/api/v1/admin/products/{p['id']}", json={"active": False})
    assert anon.get("/api/v1/products/" + p["slug"]).status_code == 404
    assert anon.get("/api/v1/products/nope").status_code == 404
