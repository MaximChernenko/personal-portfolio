#!/usr/bin/env bash
# Runs a built API image as a release would, before it may be pushed (story
# 19.1; AD-20): on a throwaway PostgreSQL 18 with the four real roles
# (tooling/staging/neon-*.sql) it migrates as portfolio_migrator, starts the
# API as portfolio_api, runs the smoke checks and reads one export, which
# proves that the API's role can read what the migrations created.
#
#   tooling/check-image.sh <image>
#
# It needs Docker, Node.js, openssl and curl, no cloud access and no
# credential: every password is made here and dies with the containers. CI
# runs it in the image job before any Google credential exists. Exits 1 at
# the first failure; the containers and their network are always removed.
set -euo pipefail

IMAGE="${1:-}"
[ -n "$IMAGE" ] || {
  echo "usage: $0 <image>" >&2
  exit 2
}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# The digest-pinned server of the integration tests and the rehearsal.
POSTGRES_IMAGE="postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42"
NAME="pf-image-check-$$"

fail() {
  echo "image check: $*" >&2
  exit 1
}
cleanup() {
  docker rm --force --volumes "$NAME-api" "$NAME-db" >/dev/null 2>&1 || true
  docker network rm "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

POSTGRES_PASSWORD="$(openssl rand -hex 24)"
PORTFOLIO_MIGRATOR_PASSWORD="$(openssl rand -hex 24)"
PORTFOLIO_API_PASSWORD="$(openssl rand -hex 24)"
PORTFOLIO_ADMIN_PASSWORD="$(openssl rand -hex 24)"
PORTFOLIO_BACKUP_PASSWORD="$(openssl rand -hex 24)"
export POSTGRES_PASSWORD PORTFOLIO_MIGRATOR_PASSWORD PORTFOLIO_API_PASSWORD \
  PORTFOLIO_ADMIN_PASSWORD PORTFOLIO_BACKUP_PASSWORD
export PORTFOLIO_ADMIN_ROTATE=off PORTFOLIO_BACKUP_ROTATE=off

echo "== PostgreSQL 18 with the real roles"
docker network create "$NAME" >/dev/null
docker run --detach --name "$NAME-db" --network "$NAME" \
  -e POSTGRES_PASSWORD "$POSTGRES_IMAGE" >/dev/null
ready=0
for _ in $(seq 1 60); do
  # Over TCP: the server that initialises the data directory has no TCP port.
  if docker exec "$NAME-db" pg_isready -q -h 127.0.0.1 -U postgres; then
    ready=1
    break
  fi
  sleep 1
done
[ "$ready" = 1 ] || fail "PostgreSQL did not start"
for script in neon-roles neon-admin-role neon-backup-role; do
  docker exec -i -e PORTFOLIO_MIGRATOR_PASSWORD -e PORTFOLIO_API_PASSWORD \
    -e PORTFOLIO_ADMIN_PASSWORD -e PORTFOLIO_ADMIN_ROTATE \
    -e PORTFOLIO_BACKUP_PASSWORD -e PORTFOLIO_BACKUP_ROTATE \
    "$NAME-db" psql -X -U postgres -f - <"$HERE/staging/$script.sql" ||
    fail "$script.sql failed"
done

echo "== Migrations as portfolio_migrator, as the release runs them"
MIGRATION_DATABASE_URL="postgresql://portfolio_migrator:$PORTFOLIO_MIGRATOR_PASSWORD@$NAME-db/portfolio" \
  docker run --rm --network "$NAME" --read-only --cap-drop ALL \
  --security-opt no-new-privileges -e MIGRATION_DATABASE_URL \
  "$IMAGE" node dist/adapters/db/migrate.js || fail "the migrations failed"

echo "== The API as portfolio_api"
credential="$(openssl rand -hex 32)"
DATABASE_URL="postgresql://portfolio_api:$PORTFOLIO_API_PASSWORD@$NAME-db/portfolio"
EXPORT_CREDENTIAL_SHA256="$(printf '%s' "$credential" | openssl dgst -sha256 -r | cut -d' ' -f1)"
BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
export DATABASE_URL EXPORT_CREDENTIAL_SHA256 BETTER_AUTH_SECRET
# Cloud Run's limits; the names of a real environment, the values of none.
docker run --detach --name "$NAME-api" --network "$NAME" --publish 127.0.0.1::8080 \
  --cpus 1 --memory 1g --cap-drop ALL --security-opt no-new-privileges \
  -e DATABASE_URL -e EXPORT_CREDENTIAL_SHA256 -e BETTER_AUTH_SECRET \
  -e API_COMMIT_SHA="$(printf '%040d' 0)" \
  -e DEPLOY_ENVIRONMENT=production -e TRUST_PROXY_HOPS=1 \
  -e AUTH_ORIGIN=https://cms.example.test \
  -e PUBLIC_SITE_ORIGIN=https://site.example.test \
  -e GITHUB_REPOSITORY=example/example \
  -e GITHUB_DISPATCH_TOKEN=placeholder-not-a-token \
  -e MEDIA_BUCKET=placeholder-bucket \
  "$IMAGE" >/dev/null
base="http://$(docker port "$NAME-api" 8080/tcp 2>/dev/null | head -n 1)" ||
  base="http://"
ready=0
for _ in $(seq 1 60); do
  if curl --silent --fail --max-time 5 --output /dev/null "$base/api/health"; then
    ready=1
    break
  fi
  [ "$(docker inspect --format '{{.State.Running}}' "$NAME-api")" = true ] || break
  sleep 1
done
if [ "$ready" != 1 ]; then
  # Placeholders only: this log can hold nothing private.
  docker logs "$NAME-api" 2>&1 | tail -n 20 >&2
  fail "the API did not start"
fi

echo "== Smoke checks"
node "$HERE/staging-smoke.mjs" --allow-http "$base" || fail "the smoke checks failed"

echo "== One export, read by the API's role"
status="$(printf 'header = "Authorization: Bearer %s"\n' "$credential" |
  curl --config - --silent --max-time 30 --output /dev/null \
    --write-out '%{http_code}' "$base/api/export")" || status="no response"
if [ "$status" != 200 ]; then
  docker logs "$NAME-api" 2>&1 | tail -n 20 >&2
  fail "the export answered $status"
fi
echo "Image check passed."
