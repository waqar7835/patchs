import httpx

from app.core.config import get_settings


def verify_google_credential(credential: str) -> dict | None:
    """Check a Google Sign-In ID token. Returns {"email", "name"} or None."""
    client_id = get_settings().google_client_id
    if not client_id:
        return None
    try:
        r = httpx.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": credential},
            timeout=10,
        )
    except httpx.HTTPError:
        return None
    if r.status_code != 200:
        return None
    data = r.json()
    if data.get("aud") != client_id or str(data.get("email_verified")).lower() != "true":
        return None
    if not data.get("email"):
        return None
    return {"email": data["email"].lower(), "name": data.get("name", "")}
