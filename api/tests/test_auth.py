from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import last_code


def test_code_login_flow(env, anon):
    assert anon.get("/api/v1/auth/me").status_code == 401
    assert anon.post("/api/v1/auth/request-code", json={"email": "A@Example.com"}).json() == {"status": "sent"}
    to, code = env.sent[-1][0], last_code(env, "a@example.com")
    assert to == "a@example.com" and code.isdigit() and code in env.sent[-1][3]
    r = anon.post("/api/v1/auth/verify-code", json={"email": "a@example.com", "code": code})
    assert r.status_code == 200 and r.json()["is_admin"] is False
    assert "httponly" in r.headers["set-cookie"].lower()
    assert anon.get("/api/v1/auth/me").json()["email"] == "a@example.com"
    anon.post("/api/v1/auth/logout")
    assert anon.get("/api/v1/auth/me").status_code == 401


def test_wrong_code_and_lockout(env, anon):
    anon.post("/api/v1/auth/request-code", json={"email": "a@example.com"})
    real = last_code(env, "a@example.com")
    wrong = "000000" if real != "000000" else "111111"
    for _ in range(5):
        assert anon.post("/api/v1/auth/verify-code", json={"email": "a@example.com", "code": wrong}).status_code == 400
    # after 5 tries even the right code is refused
    assert anon.post("/api/v1/auth/verify-code", json={"email": "a@example.com", "code": real}).status_code == 400


def test_code_is_single_use(env, anon):
    anon.post("/api/v1/auth/request-code", json={"email": "a@example.com"})
    code = last_code(env, "a@example.com")
    assert anon.post("/api/v1/auth/verify-code", json={"email": "a@example.com", "code": code}).status_code == 200
    other = TestClient(app)
    assert other.post("/api/v1/auth/verify-code", json={"email": "a@example.com", "code": code}).status_code == 400


def test_request_code_is_rate_limited(env, anon):
    codes = [anon.post("/api/v1/auth/request-code", json={"email": "a@example.com"}).status_code for _ in range(6)]
    assert codes[:5] == [200] * 5 and codes[5] == 429


def test_bad_email_rejected(anon):
    assert anon.post("/api/v1/auth/request-code", json={"email": "not-an-email"}).status_code == 422


def test_admin_follows_admin_emails(admin, buyer):
    assert admin.get("/api/v1/auth/me").json()["is_admin"] is True
    assert buyer.get("/api/v1/admin/products").status_code == 403


def test_admin_requires_login(anon):
    assert anon.get("/api/v1/admin/products").status_code == 401


def test_google_login(env, anon, monkeypatch):
    from app.services import google

    monkeypatch.setattr(google, "verify_google_credential", lambda c: {"email": "g@example.com", "name": "Gee"} if c == "goodtoken123" else None)
    assert anon.post("/api/v1/auth/google", json={"credential": "badtoken1234"}).status_code == 400
    r = anon.post("/api/v1/auth/google", json={"credential": "goodtoken123"})
    assert r.status_code == 200 and r.json()["name"] == "Gee"


def test_cross_site_post_blocked(env, anon):
    r = anon.post("/api/v1/auth/request-code", json={"email": "a@example.com"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_security_headers(anon):
    r = anon.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
