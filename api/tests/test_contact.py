from app.models import ContactMessage

GOOD = {"name": "Sam", "email": "Sam@Example.com", "whatsapp": "+44 7700 900123", "message": "Do you do 50 pieces?"}


def test_contact_saved_and_emailed(env, anon, admin, monkeypatch):
    monkeypatch.setattr(env.settings, "contact_email", "owner@patchneedle.com")
    assert anon.post("/api/v1/contact", json=GOOD).status_code == 201
    assert env.sent[-1][0] == "owner@patchneedle.com" and "+44 7700 900123" in env.sent[-1][2]
    rows = admin.get("/api/v1/admin/messages").json()
    assert rows[0]["email"] == "sam@example.com" and rows[0]["handled"] is False
    assert admin.patch(f"/api/v1/admin/messages/{rows[0]['id']}", json={"handled": True}).json()["handled"] is True


def test_whatsapp_optional_but_validated(env, anon):
    assert anon.post("/api/v1/contact", json={**GOOD, "whatsapp": ""}).status_code == 201
    assert anon.post("/api/v1/contact", json={**GOOD, "whatsapp": "call me"}).status_code == 422
    assert anon.post("/api/v1/contact", json={**GOOD, "email": "nope"}).status_code == 422
    assert anon.post("/api/v1/contact", json={**GOOD, "message": "hi"}).status_code == 422


def test_honeypot_and_rate_limit(env, anon):
    assert anon.post("/api/v1/contact", json={**GOOD, "website": "http://spam"}).status_code == 201
    with env.Session() as db:
        assert db.query(ContactMessage).count() == 0
    codes = [anon.post("/api/v1/contact", json=GOOD).status_code for _ in range(5)]
    assert codes[-1] == 429


def test_messages_admin_only(buyer):
    assert buyer.get("/api/v1/admin/messages").status_code == 403
