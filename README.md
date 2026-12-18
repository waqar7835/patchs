# Patch Needle (patchneedle.com)

Monorepo: `web/` (Next.js 15, TypeScript) and `api/` (FastAPI, PostgreSQL), run with Docker Compose.

## What is built

- **Storefront**: Home, Ready-made (category filters), Our process (FAQ), Track order, Custom request, cart, sign-in, account.
- **Sign-in**: emailed 6-digit code, or Google. Orders and tracking are only visible when signed in.
- **Back office** (`/admin`, accounts listed in `ADMIN_EMAILS`): products, per-country prices and stock, categories, volume discounts, ready-made orders (pack = buys the label), custom requests (quote, production steps, balance, ship).
- **Payments**: Stripe Checkout. Ready-made: pay at checkout. Custom: 30% deposit after quote approval, balance before shipping.
- **Labels**: Shippo (Royal Mail in the UK, USPS in the USA), bought when the order is marked packed or shipped.
- **SEO**: per-page titles, descriptions, canonical URLs, Open Graph, JSON-LD, sitemap, robots, favicon from the logo.
- **Security**: HttpOnly session cookie, hashed single-use login codes with attempt limits, rate limits, Origin check on writes, upload type/size/magic-byte checks, downloads never rendered inline, security headers and CSP, production refuses a weak `SECRET_KEY`.

## Business rules (kept in one place)

Ready-made: minimum 1, ships in 2 to 3 days, volume discount across the cart (admin editable, default 10/15/25/35/50% at 1/5/10/25/50 pieces).
Custom: minimum 100, 20 to 25 days, 30% deposit after the quote is approved, balance before shipping.
Prices include taxes. Countries: UK (GBP) and USA (USD), each with its own stock.

## Run locally

```bash
cp .env.example .env        # adjust values
docker compose up --build   # web http://localhost:3000, api http://localhost:8000
```

Without Docker: `cd api && pip install -r requirements.txt && alembic upgrade head && python -m app.seed && uvicorn app.main:app --reload`, then `cd web && npm ci && npm run dev`.
With no SMTP configured, sign-in codes are written to the API log. Tests: `cd api && pytest`, `cd web && npm run lint && npm run build`.

## Things you must provide before going live

| What | Where |
| --- | --- |
| Stripe secret key and webhook secret (webhook URL `https://patchneedle.com/api/v1/webhooks/stripe`, event `checkout.session.completed`) | `.env` on the VPS |
| Shippo API key and your ship-from address | `.env` |
| SMTP details for sign-in and order emails | `.env` |
| Google OAuth client id (optional, shows the Google button) | `.env` |
| `ADMIN_EMAILS`, a 32+ character `SECRET_KEY`, `SITE_DOMAIN`, `SITE_URL` | `.env` |
| Real prices and stock for each patch | Back office |
| Flat shipping amounts (placeholders 3.99 GBP / 4.99 USD) | `SHIPPING_UK_MINOR`, `SHIPPING_US_MINOR` |

The Stripe, Shippo, Google and SMTP integrations are covered by tests using fakes. They have not been run against the live services, so do one test order in Stripe test mode and Shippo test mode before launch.

## Deploy (Contabo VPS, production only)

- Pushes to `main` and pull requests run the tests (`ci.yml`).
- Push a tag like `v1.0.0` to release: tests run, images are built to GitHub Container Registry, then **production** is deployed after a person approves it (add required reviewers to the `production` environment in GitHub).
- GitHub secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`. On the server create `/opt/patchneedle/prod/.env` (from `.env.example`) and make the images pullable (`docker login ghcr.io` on the VPS, or make the packages public). Caddy gets the HTTPS certificate automatically for `SITE_DOMAIN`; DNS for the domain must already point to the VPS.
- QA is switched off. To bring it back later, add a `deploy-qa` job (target `qa`) triggered from `main`, on its own domain.
