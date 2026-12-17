# Patch Needle

Online shop for ready-made patches (from 1 piece, volume discounts) and custom
embroidered or DTF patches (from 100 pieces, quote-based). UK and USA.

## Layout

| Folder | What it is |
| --- | --- |
| `web/` | Next.js (App Router, TypeScript): storefront pages |
| `api/` | FastAPI + SQLAlchemy + Alembic, PostgreSQL |
| `docker-compose.yml` | Local stack: db, api, web |

## Run it locally (Docker)

```bash
cp .env.example .env
docker compose up --build
```

- Site: http://localhost:3000
- API docs: http://localhost:8000/docs

## Run it without Docker

```bash
# API (uses SQLite when DATABASE_URL is not set)
cd api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head && python -m app.seed
uvicorn app.main:app --reload

# Web
cd web
npm install
npm run dev
```

The web app falls back to built-in sample products when the API is not
running, so the pages always render.

## Business rules (kept in `api/app/core/config.py`)

- Ready-made: minimum 1 piece, ships in 2 to 3 days. Volume discount counted
  across the whole cart: 1+ 10%, 5+ 15%, 10+ 25%, 25+ 35%, 50+ 50%.
- Custom: minimum 100 pieces, 20 to 25 days. 30% deposit after the quote is
  approved, balance before shipping.
- Markets: UK (GBP) and USA (USD).

## Build order

1. Foundation and pages (this slice)
2. Accounts (emailed code and Google) and admin catalog with per-country stock
3. Ready-made checkout (Stripe) and shipping labels (Shippo)
4. Custom requests, quotes, deposit and balance payments
5. Order tracking, security checks and deployment
