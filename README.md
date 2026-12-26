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

## Business rules

The numbers below are the starting values; the admin changes them in the back office (Settings and Discounts).
Stock is held for the customer from the moment they go to pay, and given back if they do not pay within about 30 minutes.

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
| Stripe secret key and webhook secret (webhook URL `https://patchneedle.com/api/v1/webhooks/stripe`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`) | `.env` on the VPS |
| Shippo API key (optional: tracking can be typed in by hand) | `.env` |
| Ship-from address for each country, parcel weights | Back office, Settings |
| Registered name, business address, returns policy, logo, icon | Back office, Settings |
| SMTP details for sign-in and order emails | `.env` |
| Google OAuth client id (optional, shows the Google button) | `.env` |
| `ADMIN_EMAILS`, a 32+ character `SECRET_KEY`, `SITE_URL` | `.env` |
| Products: picture, description, price and stock, UK / USA / both, home page | Back office, Products |
| Flat shipping amounts (3.99 GBP / 4.99 USD until changed) | Back office, Settings |

The Stripe, Shippo, Google and SMTP integrations are covered by tests using fakes. They have not been run against the live services, so do one test order in Stripe test mode and Shippo test mode before launch.

## Deploy (Contabo VPS, production only)

Layout on the server:

- One **shared Caddy** (in `/opt/apps/proxy`) owns ports 80/443 and does HTTPS for every site. It reaches this site over the external Docker network `proxy` using the aliases `patchneedle-prod-api` (port 8000) and `patchneedle-prod-web` (port 3000). Nothing in this repo publishes a host port.
- This site lives in `/opt/apps/patchneedle/prod` (compose project `patchneedle-prod`).
- The database is **Neon** (no database container).

Release flow (same as the ebayCalculator project):

1. Merge to `main` and wait for CI to pass (the deploy itself does not run the tests).
2. Tag it: `git tag v1.0.1 && git push origin v1.0.1`.
3. GitHub, Actions, **Deploy to production (VPS)**, Run workflow, type the tag.

To roll back, run the workflow again with an older tag (`v1.0.1` or later: `v1.0.0` has no `server/docker-compose.yml`). This only works if no database migration was added since that tag; otherwise the old API cannot start, so release a fix under a new tag instead.

**One-time setup**

1. GitHub, Settings, Secrets and variables, Actions: add `VPS_HOST`, `VPS_USER` (`deploy`), `VPS_SSH_KEY` (private key, its public half in the server user's `authorized_keys`) and `VPS_KNOWN_HOSTS` (the server's host key line, from `ssh-keyscan -t ed25519 <host>` run from a machine you trust). Host-key checking is strict, so a wrong value stops the deploy instead of trusting a stranger.
2. GitHub, Settings, Environments: create `production`. A required reviewer is optional, since the workflow is already started by hand.
3. On the server, create `/opt/apps/patchneedle/prod/.env` from the production section of `.env.example` (permissions `600`). Needed keys: `ENVIRONMENT`, `SECRET_KEY`, `DATABASE_URL`, `SITE_URL`, `CORS_ORIGINS`, `ADMIN_EMAILS`. SMTP, Stripe, Shippo and Google keys can stay empty until you set them up.
4. Neon: use the **direct** connection string (not `-pooler`), because migrations run when the API starts.
5. Add the Caddy blocks: paste `server/caddy-site.txt` into the shared Caddy's config in `/opt/apps/proxy` and reload it (for example `docker exec <caddy-container> caddy reload --config /etc/caddy/Caddyfile`). The workflow never touches Caddy. DNS for `patchneedle.com` and `www.patchneedle.com` must point to the VPS first.

**What a deploy does:** builds and pushes both images, copies `server/docker-compose.yml` to `/opt/apps/patchneedle/prod/`, runs `docker compose pull` and `up -d` there over SSH, then checks that `/health` and the home page answer. If the check fails, look at the logs on the server: `IMAGE_TAG=<tag> docker compose logs --tail=50 api`.

**Backups:** product pictures, the logo and customer artwork are in the Docker volume `patchneedle-prod_uploads` on the VPS (the database is backed up by Neon). To save a copy, run on the server and then move the file off it:

```bash
docker run --rm -v patchneedle-prod_uploads:/data:ro -v "$PWD:/out" alpine tar czf /out/patchneedle-uploads-$(date +%F).tar.gz -C /data .
```

**Until SMTP is configured**, sign-in codes are not emailed and only appear in the API log (the API logs a warning at startup). Set the `SMTP_*` keys before opening the shop to customers.
