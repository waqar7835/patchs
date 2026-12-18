import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.routers import admin, auth, contact, custom, public, shop

settings = get_settings()

if settings.is_production and (len(settings.secret_key) < 32 or settings.secret_key.startswith("dev-only")):
    raise RuntimeError("SECRET_KEY must be a random value of at least 32 characters in production.")

if settings.is_production and not settings.smtp_host:
    logging.getLogger("uvicorn.error").warning(
        "SMTP_HOST is empty in production: no emails are sent. Sign-in codes will only appear in "
        "this log, so customers cannot sign in by email until SMTP is configured."
    )

app = FastAPI(
    title="Patch Needle API",
    version="0.2.0",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

# The browser talks to the API through the website's own domain (/api is proxied), so CORS is
# only needed for local development with separate ports.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH"],
    allow_headers=["Content-Type"],
)

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


@app.middleware("http")
async def security(request: Request, call_next):
    # CSRF guard on top of SameSite=Lax cookies: a state-changing request that carries an Origin
    # header must come from our own site. (The Stripe webhook is server-to-server and has none.)
    if request.method not in SAFE_METHODS:
        origin = request.headers.get("origin")
        allowed = {settings.site_url.rstrip("/"), *settings.cors_origin_list}
        if origin and origin.rstrip("/") not in allowed:
            return JSONResponse({"detail": "Cross-site request blocked."}, status_code=403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = response.headers.get("Cache-Control", "no-store")
    return response


app.include_router(public.router)
app.include_router(auth.router)
app.include_router(shop.router)
app.include_router(custom.router)
app.include_router(contact.router)
app.include_router(admin.router)
