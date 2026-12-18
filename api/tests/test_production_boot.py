"""Production startup rules, checked in a fresh process (settings are read at import time)."""

import os
import subprocess
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parent.parent
STRONG = "x" * 40


def boot(**env: str) -> subprocess.CompletedProcess:
    clean = {k: v for k, v in os.environ.items() if not k.startswith(("SMTP_", "STRIPE_", "SHIPPO_", "GOOGLE_", "SECRET_", "ENVIRONMENT"))}
    clean.update({"DATABASE_URL": "sqlite://", **env})
    return subprocess.run(
        [sys.executable, "-c", "import app.main"], cwd=API_DIR, env=clean, capture_output=True, text=True
    )


def test_production_boots_with_integrations_empty():
    r = boot(ENVIRONMENT="production", SECRET_KEY=STRONG)
    assert r.returncode == 0, r.stderr


def test_production_warns_when_smtp_is_empty():
    r = boot(ENVIRONMENT="production", SECRET_KEY=STRONG)
    assert "SMTP_HOST is empty in production" in r.stderr + r.stdout


def test_no_warning_when_smtp_is_set():
    r = boot(ENVIRONMENT="production", SECRET_KEY=STRONG, SMTP_HOST="smtp.example.com")
    assert r.returncode == 0 and "SMTP_HOST is empty" not in r.stderr + r.stdout


def test_production_refuses_weak_secret_key():
    for key in ("short", "dev-only-change-me" + "x" * 30):
        r = boot(ENVIRONMENT="production", SECRET_KEY=key)
        assert r.returncode != 0 and "SECRET_KEY" in r.stderr


def test_development_is_unaffected():
    r = boot(ENVIRONMENT="development")
    assert r.returncode == 0 and "SMTP_HOST is empty" not in r.stderr
