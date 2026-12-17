#!/usr/bin/env bash
# Run on the VPS by the GitHub workflow:  deploy.sh <qa|prod> <image-tag>
set -euo pipefail

TARGET="${1:?qa or prod}"
TAG="${2:?image tag}"
DIR="/opt/patchneedle/${TARGET}"

cd "$DIR"
# .env lives only on the server (secrets are never in git).
[ -f .env ] || { echo "Missing $DIR/.env" >&2; exit 1; }

export IMAGE_TAG="$TAG"
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --remove-orphans
docker image prune -f >/dev/null

# Wait for the API to answer through Caddy before calling it a success.
DOMAIN="$(grep -E '^SITE_DOMAIN=' .env | cut -d= -f2)"
for i in $(seq 1 30); do
  if curl -fsS "https://${DOMAIN}/health" >/dev/null; then echo "Deployed ${TAG} to ${TARGET}"; exit 0; fi
  sleep 3
done
echo "Health check failed after deploy" >&2
docker compose -f docker-compose.prod.yml logs --tail=50 api >&2
exit 1
