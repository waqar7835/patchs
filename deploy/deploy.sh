#!/usr/bin/env bash
# Run on the VPS by the GitHub workflow:  deploy.sh <env> <image-tag> <ghcr-user>
# The registry token arrives on STDIN (never as an argument, never written by this script).
set -euo pipefail

TARGET="${1:?env, for example prod}"
TAG="${2:?image tag}"
GHCR_USER="${3:?registry user}"
DIR="/opt/apps/patchneedle/${TARGET}"

cd "$DIR"
# .env lives only on the server (secrets are never in git).
[ -f .env ] || { echo "Missing $DIR/.env" >&2; exit 1; }

# Always log out of the registry, however this script ends.
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null

COMPOSE="docker compose -f docker-compose.prod.yml"
export IMAGE_TAG="$TAG"
$COMPOSE pull
$COMPOSE up -d --remove-orphans
docker image prune -f >/dev/null

# Wait for the API to answer through the shared Caddy before calling it a success.
DOMAIN="$(grep -E '^SITE_DOMAIN=' .env | head -n1 | cut -d= -f2- | tr -d "\r\"' ")"
[ -n "$DOMAIN" ] || { echo "SITE_DOMAIN is not set in $DIR/.env" >&2; exit 1; }
for _ in $(seq 1 30); do
  if curl -fsS "https://${DOMAIN}/health" >/dev/null; then
    echo "Deployed ${TAG} to ${TARGET}"
    exit 0
  fi
  sleep 3
done
echo "Health check failed after deploy" >&2
$COMPOSE logs --tail=50 api >&2
exit 1
