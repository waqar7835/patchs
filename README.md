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

Layout on the server:

- One **shared Caddy** (in `/opt/apps/proxy`) owns ports 80/443 and does HTTPS for every site. It reaches this site over the external Docker network `proxy` using the aliases `patchneedle-prod-api` (port 8000) and `patchneedle-prod-web` (port 3000). Nothing in this repo publishes a host port.
- This site lives in `/opt/apps/patchneedle/prod` (compose project `patchneedle-prod`).
- The database is **Neon** (no database container).

Release flow: push a tag like `v1.0.0` -> tests -> images built and pushed to GitHub Container Registry -> deploy to production after a person approves it in the `production` environment. Pushes to `main` and pull requests only run the tests.

**One-time setup**

1. GitHub, Settings, Secrets and variables, Actions: add `VPS_HOST`, `VPS_USER` (`deploy`), `VPS_SSH_KEY` (private key, its public half in the server user's `authorized_keys`) and `VPS_KNOWN_HOSTS` (the server's host key line, from `ssh-keyscan -t ed25519 <host>` run from a machine you trust). Host-key checking is strict, so a wrong value stops the deploy instead of trusting a stranger.
2. GitHub, Settings, Environments: create `production` and add yourself as a required reviewer.
3. On the server, create `/opt/apps/patchneedle/prod/.env` from the production section of `.env.example` (permissions `600`). Needed keys: `ENVIRONMENT`, `SECRET_KEY`, `DATABASE_URL`, `SITE_URL`, `SITE_DOMAIN`, `CORS_ORIGINS`, `ADMIN_EMAILS`. SMTP, Stripe, Shippo and Google keys can stay empty until you set them up.
4. Neon: use the **direct** connection string (not `-pooler`), because migrations run when the API starts.
5. Add the Caddy blocks: paste `deploy/caddy-site.txt` into the shared Caddy's config in `/opt/apps/proxy` and reload it (for example `docker exec <caddy-container> caddy reload --config /etc/caddy/Caddyfile`). The workflow never touches Caddy. DNS for `patchneedle.com` and `www.patchneedle.com` must point to the VPS first.

**What a deploy does:** the workflow copies only `docker-compose.prod.yml` and `deploy/deploy.sh` to the server, then runs the script over SSH. The script logs in to ghcr.io with a short-lived token sent over stdin (and always logs out), pulls the images, runs `docker compose up -d --remove-orphans`, prunes old images and checks `https://$SITE_DOMAIN/health`. If the check fails it prints the API logs.

**Until SMTP is configured**, sign-in codes are not emailed and only appear in the API log (the API logs a warning at startup). Set the `SMTP_*` keys before opening the shop to customers.
