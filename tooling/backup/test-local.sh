#!/usr/bin/env bash
# The backup and restore rehearsal on this computer (story 11.7): the real
# image, two PostgreSQL 18 servers whose owner role is no superuser (as on
# Neon), an S3 server in place of R2, a folder in place of the media bucket, a
# throwaway key, and a monitor that counts pings. Run by hand after a change to
# this folder, the role scripts or a migration; CI does not run it. Nothing in
# it reaches a cloud. About a minute, plus the first image build.
#
#   pnpm build:contracts && pnpm --filter @portfolio/api build
#   tooling/backup/test-local.sh          KEEP_LOGS=<new folder> keeps the output
#
# Failures are injected by commands put in front of the real ones (SHIM_*).
# What only R2 can prove (its lock, its lifecycle, the token's limits) is in
# docs/staging-checklist.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
IMAGE="portfolio-backup:local"
PG_IMAGE="postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42"
ID="pf-backup-test-$$"
TMP="$(mktemp -d)"
CANARY="canary-row-content-7431"
FAILED="$TMP/failed"

cleanup() {
  [ -z "${KEEP_LOGS:-}" ] || cp -R "$TMP/out" "$KEEP_LOGS"
  docker ps -aq --filter "label=$ID" | xargs docker rm -fv >/dev/null 2>&1 || true
  docker network rm "$ID" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

pass() { echo "ok    $*"; }
bad() {
  echo "FAIL  $*"
  echo "$*" >>"$FAILED"
}
# check <description> <command>...
check() {
  local what="$1"
  shift
  if "$@" >/dev/null 2>&1; then pass "$what"; else bad "$what"; fi
}
refute() {
  local what="$1"
  shift
  if "$@" >/dev/null 2>&1; then bad "$what"; else pass "$what"; fi
}
has() { grep -qF -- "$2" "$1"; }

[ -f "$ROOT/apps/api/dist/cli/admin.js" ] || {
  echo "Build the API first: pnpm build:contracts && pnpm --filter @portfolio/api build" >&2
  exit 1
}
docker build -q -t "$IMAGE" "$ROOT/tooling/backup" >/dev/null
docker network create "$ID" >/dev/null

mkdir -p "$TMP"/{media,shim,out,s3}
docker run --rm "$IMAGE" age-keygen >"$TMP/key" 2>/dev/null
grep -oE 'age1[a-z0-9]{58}' "$TMP/key" | head -n 1 >"$TMP/recipient.txt"
KEY="$(grep '^AGE-SECRET-KEY-1' "$TMP/key")"
docker run --rm "$IMAGE" age-keygen >"$TMP/key" 2>/dev/null
grep -oE 'age1[a-z0-9]{58}' "$TMP/key" | head -n 1 >"$TMP/new-recipient.txt"
NEW_KEY="$(grep '^AGE-SECRET-KEY-1' "$TMP/key")"
rm "$TMP/key"

# --- Injected failures -------------------------------------------------------
# rclone: a call whose arguments match SHIM_MATCH fails or kills the whole job.
cat >"$TMP/shim/rclone" <<'SH'
#!/bin/bash
if [ -n "${SHIM_MATCH:-}" ] && [[ "$*" =~ $SHIM_MATCH ]]; then
  [ "$SHIM_ACTION" != kill ] || kill -9 -- -1
  # The API's last step of deleting an image, whose objects are gone already.
  [ "$SHIM_ACTION" = delete ] || exit 1
  psql -h source -U postgres -d portfolio -X -q -c "DELETE FROM media_asset WHERE id = '$SHIM_IMAGE'"
fi
exec /usr/local/bin/rclone "$@"
SH
cat >"$TMP/shim/pg_dump" <<'SH'
#!/bin/bash
args=()
for arg; do
  [ "${SHIM_DUMP:-}" = everything ] && [[ "$arg" = --exclude-table-data=* ]] && continue
  args+=("$arg")
  [[ "$arg" = --file=* ]] && file="${arg#--file=}"
done
/usr/lib/postgresql/18/bin/pg_dump "${args[@]}" || exit
[ "${SHIM_DUMP:-}" != truncated ] || truncate -s -2000 "$file"
SH
cat >"$TMP/shim/date" <<'SH'
#!/bin/bash
[ -n "${SHIM_NOW:-}" ] && exec echo "$SHIM_NOW"
exec /usr/bin/date "$@"
SH
chmod -R a+rwX "$TMP"
chmod a+x "$TMP"/shim/*

# --- Servers -----------------------------------------------------------------
for server in source target rehearsal; do
  publish=()
  [ "$server" = rehearsal ] || publish=(-p "127.0.0.1::5432")
  docker run -d --label "$ID" --network "$ID" --name "$ID-$server" \
    --network-alias "$server" ${publish[@]+"${publish[@]}"} \
    -e POSTGRES_HOST_AUTH_METHOD=trust --tmpfs /var/lib/postgresql \
    "$PG_IMAGE" -c fsync=off >/dev/null
done
# It remembers folder listings, so the buckets exist before it starts, and the
# altered ones are served by a second server.
serve_s3() { # serve_s3 <name>
  docker run -d --label "$ID" --network "$ID" --name "$ID-$1" --network-alias "$1" \
    -v "$TMP/s3:/s3" --user "$(id -u)" "$IMAGE" rclone \
    --config "" serve s3 --addr :8080 --auth-key test-id,test-secret /s3 >/dev/null
}
for bucket in normal truncated everything killed missing damaged refused unmarked nohost nokey noping pair deleted; do
  mkdir "$TMP/s3/$bucket"
done
serve_s3 s3
docker run -d --label "$ID" --network "$ID" --name "$ID-monitor" --network-alias monitor \
  "$IMAGE" perl -MIO::Socket::INET -e '
    $| = 1; my $s = IO::Socket::INET->new(LocalPort => 8080, Listen => 20, ReuseAddr => 1) or die;
    while (my $c = $s->accept) { my $line = <$c>; print $line;
      while (<$c>) { last if /^\r?$/ } print $c "HTTP/1.0 200 OK\r\nContent-Length: 0\r\n\r\n"; close $c }' >/dev/null
pings() { docker logs "$ID-monitor" 2>/dev/null | grep -c "GET /$1 " || true; }

psql_on() { # psql_on <server> <user> <database>
  docker exec -i -e PORTFOLIO_MIGRATOR_PASSWORD=x -e PORTFOLIO_API_PASSWORD=x \
    -e PORTFOLIO_ADMIN_PASSWORD=x -e PORTFOLIO_ADMIN_ROTATE=off \
    -e PORTFOLIO_BACKUP_PASSWORD=x -e PORTFOLIO_BACKUP_ROTATE=off \
    "$ID-$1" psql -h 127.0.0.1 -U "$2" -d "$3" -X -qAt -v ON_ERROR_STOP=1 "${@:4}"
}
url_of() { # url_of <server> <role>
  echo "postgres://$2@$(docker port "$ID-$1" 5432 | head -n 1)/portfolio"
}
prepare() { # the role scripts, run as the runbook runs them
  local server="$1" owner="$2" script
  for _ in $(seq 60); do
    psql_on "$server" postgres postgres -c "SELECT 1" >/dev/null 2>&1 && break
    sleep 0.5
  done
  [ "$owner" = postgres ] || psql_on "$server" postgres postgres \
    -c "CREATE ROLE $owner LOGIN CREATEROLE CREATEDB"
  for script in neon-roles neon-admin-role neon-backup-role; do
    psql_on "$server" "$owner" postgres -f - <"$ROOT/tooling/staging/$script.sql"
  done
  # What Neon puts into every database, for its own roles.
  [ "$owner" = postgres ] || psql_on "$server" postgres portfolio <<'SQL'
CREATE ROLE cloud_admin SUPERUSER;
CREATE ROLE neon_superuser;
ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public
  GRANT ALL ON TABLES TO neon_superuser WITH GRANT OPTION;
ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public
  GRANT ALL ON SEQUENCES TO neon_superuser WITH GRANT OPTION;
SQL
}
for server in source target; do prepare "$server" neondb_owner >"$TMP/out/roles-$server" & done
prepare rehearsal postgres >"$TMP/out/roles-rehearsal" &
wait
check "the backup role script creates the role" has "$TMP/out/roles-source" "portfolio_backup: created"
psql_on source neondb_owner postgres -f - <"$ROOT/tooling/staging/neon-backup-role.sql" >"$TMP/out/roles-again"
check "repeating it keeps the password" has "$TMP/out/roles-again" "exists, password unchanged"
psql_on source postgres postgres -c "GRANT pg_read_all_data TO portfolio_backup"
refute "it refuses a role with a membership" psql_on source neondb_owner postgres -f - \
  <"$ROOT/tooling/staging/neon-backup-role.sql"
psql_on source postgres postgres -c "REVOKE pg_read_all_data FROM portfolio_backup"

# --- Content -----------------------------------------------------------------
migrate() { MIGRATION_DATABASE_URL="$(url_of "$1" portfolio_migrator)" node "$ROOT/apps/api/dist/adapters/db/migrate.js"; }
migrate source >"$TMP/out/migrate-source"
# Neon's version stamp on every column. PostgreSQL itself refuses the setting,
# so it is written into the catalog. The setting of our own must survive.
psql_on source postgres portfolio <<'SQL'
SET allow_system_table_mods = on;
UPDATE pg_attribute SET attoptions = '{pg_attver=34761008}'
 WHERE attnum > 0 AND NOT attisdropped AND attrelid IN
   (SELECT oid FROM pg_class WHERE relkind = 'r'
       AND relnamespace IN ('public'::regnamespace, 'portfolio_migrations'::regnamespace));
UPDATE pg_attribute SET attoptions = NULL
 WHERE attrelid = 'media_asset'::regclass AND attname = 'file_name';
ALTER TABLE media_asset ALTER COLUMN file_name SET (n_distinct = 10);
SQL
assets=""
for n in 1 2; do
  id="0000000$n-0000-4000-8000-000000000000"
  head -c $((n * 70000)) /dev/urandom >"$TMP/master"
  hash="$(shasum -a 256 "$TMP/master" | cut -d' ' -f1)"
  mkdir -p "$TMP/media/masters" "$TMP/media/variants/$id-$hash"
  mv "$TMP/master" "$TMP/media/masters/$id-$hash.webp"
  for width in 320 640; do head -c 5000 /dev/urandom >"$TMP/media/variants/$id-$hash/$width.webp"; done
  assets+="('$id', '$hash', 'ready', '$CANARY.jpg', 640, 400, '{320,640}', now()),"
  [ "$n" != 1 ] || FIRST="$id-$hash"
  SECOND="$id-$hash"
done
# A CV in the database (story 20.3), as large as one can be: it must come back
# byte for byte.
{
  printf '%%PDF-1.4\n'
  head -c $((5242880 - 9 - 6)) /dev/urandom
  printf '%%%%EOF\n'
} >"$TMP/cv.pdf"
CV_HASH="$(shasum -a 256 "$TMP/cv.pdf" | cut -d' ' -f1)"
psql_on source postgres portfolio >/dev/null <<SQL
UPDATE site_state SET content_version = 45;
INSERT INTO media_asset (id, content_hash, state, file_name, width, height, variant_widths, ready_at)
VALUES ${assets} (gen_random_uuid(), repeat('a', 64), 'processing', 'half.jpg', 640, 400, '{320}', NULL);
INSERT INTO content_item (type, working_body, working_governance, working_schema_version, working_saved_at)
VALUES ('project', '{"title": "$CANARY"}', '{}', 1, now());
-- An approved NDA-sensitive revision (story 16.1): both must come back.
WITH item AS (
  INSERT INTO content_item (type, working_body, working_governance, working_schema_version, working_saved_at)
  VALUES ('project', '{"title": "$CANARY"}', '{"evidenceLabel": "commercial", "ndaSensitive": true}', 1, now())
  RETURNING id
), revision AS (
  INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance,
                                  available_locales, nda_effective_sensitive, slug)
  SELECT id, 1, 1, '{"title": "$CANARY"}', '{"evidenceLabel": "commercial", "ndaSensitive": true}',
         '{en}', true, 'approved' FROM item
  RETURNING id
)
INSERT INTO nda_confirmation (revision_id, checklist_version) SELECT id, 1 FROM revision;
INSERT INTO "user" (id, name, email, "emailVerified") VALUES ('owner', 'Owner', '$CANARY@example.org', true);
INSERT INTO "twoFactor" (id, secret, "backupCodes", "userId") VALUES ('factor', 'x', 'x', 'owner');
INSERT INTO "session" (id, "expiresAt", token, "updatedAt", "userId") VALUES ('s', now() + '1 day', 'token', now(), 'owner');
INSERT INTO session_mfa (session_id, method) VALUES ('s', 'totp');
INSERT INTO "verification" (id, identifier, value, "expiresAt") VALUES ('v', '2fa-x', 'owner', now() + '1 day');
INSERT INTO "rateLimit" (id, key, count, "lastRequest") VALUES ('r', '203.0.113.7|/', 1, 1);
INSERT INTO totp_claim (user_id, two_factor_id, code_mac) VALUES ('owner', 'factor', decode(repeat('00', 32), 'hex'));
SQL

{
  printf "INSERT INTO cv_document (content_hash, content, file_name) VALUES ('%s', decode('" "$CV_HASH"
  base64 <"$TMP/cv.pdf" | tr -d '\n'
  printf "', 'base64'), '%s.pdf');\n" "$CANARY"
  printf "INSERT INTO cv_reference (source_item_id, slot, content_hash) SELECT id, 'live', '%s' FROM content_item WHERE type = 'profile';\n" "$CV_HASH"
} | psql_on source postgres portfolio -f - >/dev/null

# --- Commands under test -----------------------------------------------------
# A run takes seconds; one that hangs fails its check instead of the evening.
LIMIT=(timeout --kill-after=5 60)
# backup <case> [docker options]: one run into the bucket named after the case;
# its log goes to out/<case> and its exit code to out/<case>.code.
backup() {
  local name="$1" code=0
  shift
  docker run --rm --init --label "$ID" --network "$ID" -v "${RECIPIENT:-$TMP/recipient.txt}:/opt/backup/recipient.txt:ro" \
    -v "${MEDIA:-$TMP/media}:/media-source:ro" -v "$TMP/shim:/shim:ro" \
    -e PATH=/shim:/usr/local/bin:/usr/bin:/bin:/usr/lib/postgresql/18/bin \
    -e BACKUP_DB_HOST=source -e BACKUP_DB_PASSWORD=x -e BACKUP_DB_SSLMODE=disable \
    -e BACKUP_REMOTE="r2:${name%%.*}" -e MEDIA_REMOTE=/media-source \
    -e RCLONE_CONFIG_R2_ENDPOINT=http://s3:8080 -e RCLONE_CONFIG_R2_ACCESS_KEY_ID=test-id \
    -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=test-secret \
    -e CLOUD_RUN_EXECUTION="job-${name//./-}" -e PING_URL="http://monitor:8080/$name" \
    "$@" "$IMAGE" "${LIMIT[@]}" /opt/backup/backup.sh >"$TMP/out/$name" 2>&1 || code=$?
  echo "$code" >"$TMP/out/$name.code"
}
# restore <case> <key> <bucket> [docker options --] <arguments>
restore() {
  local name="$1" key="$2" bucket="$3" code=0 options=()
  shift 3
  if [[ " $* " = *" -- "* ]]; then
    while [ "$1" != -- ]; do
      options+=("$1")
      shift
    done
    shift
  fi
  printf '%s' "$key" | docker run --rm --init -i --label "$ID" --network "container:$ID-rehearsal" \
    -e BACKUP_REMOTE="r2:$bucket" -e RCLONE_CONFIG_R2_ENDPOINT="http://$S3_ADDRESS:8080" \
    -e RCLONE_CONFIG_R2_ACCESS_KEY_ID=test-id -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=test-secret \
    ${options[@]+"${options[@]}"} "$IMAGE" "${LIMIT[@]}" /opt/backup/restore.sh "$@" >"$TMP/out/$name" 2>&1 || code=$?
  echo "$code" >"$TMP/out/$name.code"
}
address_of() { docker inspect -f "{{(index .NetworkSettings.Networks \"$ID\").IPAddress}}" "$ID-$1"; }
exited() { [ "$(cat "$TMP/out/$1.code")" = "$2" ]; }
backups_in() { ls "$TMP/s3/$1/db"; }
marker_of() { echo "$TMP/s3/$1/db/$2/complete.json"; }
no_marker() { [ -z "$(find "$TMP/s3/$1" -name complete.json)" ]; }
no_dump() { [ -z "$(find "$TMP/s3/$1" -name '*.age')" ]; }
logged() { jq -r "select(.event == \"backup.complete\") | .$2" "$TMP/out/$1"; }

echo "== Backups"
mkdir -p "$TMP/media-missing/masters" "$TMP/media-damaged"
cp -R "$TMP/media/." "$TMP/media-damaged/"
printf 'x' >>"$TMP/media-damaged/masters/$FIRST.webp"
chmod -R a+rwX "$TMP"
backup normal &
backup truncated -e SHIM_DUMP=truncated &
backup everything -e SHIM_DUMP=everything &
backup killed -e SHIM_MATCH='copy --files-from-raw' -e SHIM_ACTION=kill &
MEDIA="$TMP/media-missing" backup missing &
MEDIA="$TMP/media-damaged" backup damaged &
wait
backup refused -e SHIM_MATCH='copy --ignore-existing' -e SHIM_ACTION=fail &
backup unmarked -e SHIM_MATCH='complete.json' -e SHIM_ACTION=fail &
backup nohost -e BACKUP_DB_HOST=nowhere &
RECIPIENT=/dev/null backup nokey &
backup noping -e PING_URL=http://monitor:9/ &
backup pair.a &
(sleep 1.2 && backup pair.b) &
wait

FULL="$(backups_in normal)"
check "a run completes" exited normal 0
check "it pings once" test "$(pings normal)" = 1
check "it logs the marker's SHA-256" test "$(logged normal marker_sha256)" = \
  "$(shasum -a 256 "$(marker_of normal "$FULL")" | cut -d' ' -f1)"
check "it logs the marker's run id" test "$(logged normal run_id)" = "$(jq -r .run_id "$(marker_of normal "$FULL")")"
check "the marker holds the restored values and only ready images" jq -e \
  '.content_version == 45 and (.last_migration | startswith("0017_")) and .images.count == 6' "$(marker_of normal "$FULL")"
for name in truncated everything; do
  check "$name dump: the run fails" exited "$name" 1
  check "$name dump: nothing is uploaded" no_dump "$name"
  check "$name dump: no ping" test "$(pings "$name")" = 0
done
check "a dump with sessions is named" has "$TMP/out/everything" excluded_rows_in_dump
for name in killed missing damaged refused unmarked; do
  refute "$name: the run fails" exited "$name" 0
  refute "$name: its dump was uploaded" no_dump "$name"
  check "$name: no marker" no_marker "$name"
  check "$name: no ping" test "$(pings "$name")" = 0
done
check "nohost: fails at connect" has "$TMP/out/nohost" '"event":"backup.failed","run_id":"job-nohost-0","step":"connect"'
check "nokey: refused without a public key" has "$TMP/out/nokey" no_single_public_key
check "a failed ping leaves a complete backup" exited noping 0
check "a failed ping is logged" has "$TMP/out/noping" backup.ping_failed
check "two overlapping runs both complete" test "$(cat "$TMP/out/pair.a.code" "$TMP/out/pair.b.code" | tr -d '\n')" = 00
check "each has its own folder" test "$(backups_in pair | wc -l | tr -d ' ')" = 2

NOW="$(jq -r .started_at "$(marker_of normal "$FULL")")"
backup pair.c &
backup normal.collision -e SHIM_NOW="$NOW" &
backup killed.next &
wait
RECIPIENT="$TMP/new-recipient.txt" backup pair.rekeyed
check "the next run reuses the stored images" jq -e 'select(.event == "backup.images") | .missing == 0' "$TMP/out/pair.c"
check "after a change of key every image is stored again" jq -e \
  'select(.event == "backup.images") | .missing == 6' "$TMP/out/pair.rekeyed"
refute "a second run in the same second fails" exited normal.collision 0
check "the run after a killed one completes" exited killed.next 0

echo "== Nothing leaks"
refute "no log holds row content" grep -rqF "$CANARY" "$TMP/out"
refute "no log holds a password or key" grep -rqE 'test-secret|AGE-SECRET-KEY' "$TMP/out"
refute "no stored object holds row content" grep -rqF "$CANARY" "$TMP/s3"
check "every stored object but the marker is an age file" test -z \
  "$(find "$TMP/s3" -type f ! -name complete.json -exec sh -c 'head -c 21 "$1" | grep -qx "age-encryption.org/v1" || echo "$1"' _ {} \;)"

echo "== Refused restores"
SHA="$(logged normal marker_sha256)"
OTHER_SHA="$(printf 'x' | shasum -a 256 | cut -d' ' -f1)"
variant() { cp -R "$TMP/s3/normal" "$TMP/s3/$1"; }
for name in cut-dump bad-dump bad-marker false-marker no-image short-image bad-image empty-marker; do variant "$name"; done
D="db/$FULL"
truncate_by_one() { head -c $(($(wc -c <"$1") - 1)) "$1" >"$TMP/cut" && cat "$TMP/cut" >"$1"; }
# To another value, also when the byte was a 1 already.
flip_last_byte() {
  local other='\001'
  [ "$(tail -c 1 "$1" | od -An -tu1 | tr -d ' ')" != 1 ] || other='\002'
  truncate_by_one "$1" && printf "$other" >>"$1"
}
truncate_by_one "$TMP/s3/cut-dump/$D/portfolio.dump.age"
flip_last_byte "$TMP/s3/bad-dump/$D/portfolio.dump.age"
edit_marker() { jq "$2" "$(marker_of normal "$FULL")" >"$(marker_of "$1" "$FULL")"; }
edit_marker bad-marker '.images.count = "6"'
edit_marker false-marker '.content_version = 46'
: >"$(marker_of empty-marker "$FULL")"
rm "$TMP/s3/no-image/media/"*"/masters/$FIRST.webp.age"
truncate_by_one "$(ls "$TMP/s3/short-image/media/"*"/masters/$FIRST.webp.age")"
flip_last_byte "$(ls "$TMP/s3/bad-image/media/"*"/masters/$FIRST.webp.age")"
chmod -R a+rwX "$TMP/s3"
KILLED="$(backups_in killed | head -n 1)"
serve_s3 altered
S3_ADDRESS="$(address_of altered)"
(
  restore list-killed "" killed list
  restore r-killed "$KEY" killed restore "$KILLED"
) &
restore list-marker "" empty-marker list &
for name in cut-dump bad-dump bad-marker false-marker empty-marker; do
  restore "r-$name" "$KEY" "$name" restore "$FULL" &
done
wait
for name in no-image short-image bad-image; do restore "r-$name" "$KEY" "$name" restore "$FULL" & done
restore r-wrong-key "$NEW_KEY" normal restore "$FULL" &
restore r-other-log "$KEY" normal restore "$FULL" --job-sha256 "$OTHER_SHA" &
restore r-no-sha "$KEY" normal restore "$FULL" --recover-database target &
restore r-no-media "$KEY" normal restore "$FULL" --job-sha256 "$SHA" --recover-media /absent &
wait
check "list: the killed run is incomplete" has "$TMP/out/list-killed" "$KILLED  incomplete  no complete.json"
check "list: the run after it is complete" has "$TMP/out/list-killed" "  complete    content version 45"
check "list: an empty marker is incomplete" has "$TMP/out/list-marker" "incomplete  invalid marker"
refused() { # refused <case> <what it says>
  check "$1 is refused: $2" sh -c 'grep -qF -- "$2" "$1" && [ "$(cat "$1.code")" = 1 ]' _ "$TMP/out/r-$1" "$2"
}
refused killed "$KILLED is incomplete"
refused cut-dump "the dump's size differs"
refused bad-dump "the dump's SHA-256 differs"
refused bad-marker "its marker is not valid (images.count)"
refused empty-marker "its marker is not valid"
refused false-marker "the dump is not the one the marker describes"
refused no-image "1 images are missing"
refused short-image "the images differ from the marker"
refused bad-image "$FIRST.webp is damaged"
refused wrong-key "this private key does not open the dump"
refused other-log "the marker is not the one the job logged"
refused no-media "/absent cannot be read; nothing was written"
refused no-sha "a recovery needs --job-sha256"
check "none of them wrote anything" test 0 = "$(psql_on rehearsal postgres portfolio -c \
  "SELECT count(*) FROM pg_tables WHERE schemaname IN ('public', 'portfolio_migrations')")"

echo "== Rehearsal and recovery"
mkdir -p "$TMP/recovered"
chmod a+rwX "$TMP/recovered"
TARGET_ADDRESS="$(address_of target)"
restore rehearsal "$KEY" normal restore "$FULL" --job-sha256 "$SHA" &
restore recovery "neon-password
$KEY" normal -v "$TMP/recovered:/recovered" -e TARGET_SSLMODE=disable -- \
  restore "$FULL" --job-sha256 "$SHA" --recover-database "$TARGET_ADDRESS" --recover-media /recovered &
wait
cat "$TMP/out/rehearsal"
check "the rehearsal succeeds" exited rehearsal 0
check "the recovery succeeds, through an owner that is no superuser" exited recovery 0
check "every image is recovered byte for byte" diff -r "$TMP/media" "$TMP/recovered"

# PostgreSQL prints a restored CHECK without its redundant parentheses, and
# Neon's own entries are not restored.
schema() {
  docker exec "$ID-$1" pg_dump -h 127.0.0.1 -U postgres -d portfolio --schema-only \
    --restrict-key=test | tr -d '()' | grep -vE '^(--.*)?$|cloud_admin|pg_attver'
}
roles() {
  psql_on "$1" postgres portfolio -c "SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolcanlogin,
      rolreplication, rolbypassrls, rolinherit, rolconfig,
      (SELECT count(*) FROM pg_auth_members WHERE member = r.oid)
    FROM pg_roles r WHERE rolname LIKE 'portfolio\_%' ORDER BY 1"
  psql_on "$1" postgres portfolio -c "SELECT acl::text FROM pg_database, unnest(datacl) AS acl
    WHERE datname = 'portfolio' ORDER BY 1"
}
content() {
  psql_on "$1" postgres portfolio -c "SELECT * FROM content_item ORDER BY id" \
    -c "SELECT * FROM published_revision ORDER BY id" \
    -c "SELECT * FROM nda_confirmation ORDER BY revision_id" -c "SELECT * FROM media_asset ORDER BY id" \
    -c "SELECT content_hash, md5(content), file_name, uploaded_at FROM cv_document" \
    -c "SELECT * FROM cv_reference" -c 'SELECT * FROM "user"' -c "SELECT * FROM site_state" \
    -c "SELECT * FROM portfolio_migrations.applied ORDER BY name"
}
for server in source target rehearsal; do
  schema "$server" >"$TMP/out/schema-$server"
  roles "$server" >"$TMP/out/roles-of-$server"
  content "$server" >"$TMP/content-$server"
done
for server in target rehearsal; do
  check "$server: same tables, owners and grants as the source" cmp "$TMP/out/schema-source" "$TMP/out/schema-$server"
  check "$server: same four roles and database rights" cmp "$TMP/out/roles-of-source" "$TMP/out/roles-of-$server"
  check "$server: same content" cmp "$TMP/content-source" "$TMP/content-$server"
done
check "an NDA approval comes back with its revision" test 1 = "$(psql_on target postgres portfolio -c \
  "SELECT count(*) FROM nda_confirmation n JOIN published_revision r ON r.id = n.revision_id
    WHERE r.nda_effective_sensitive AND n.checklist_version = 1")"
psql_on target postgres portfolio -c "SELECT encode(content, 'base64') FROM cv_document" |
  tr -d '\n' | base64 -d >"$TMP/cv-restored.pdf"
check "the CV comes back with its SHA-256" test "$CV_HASH" = "$(shasum -a 256 "$TMP/cv-restored.pdf" | cut -d' ' -f1)"
check "it is the one its Profile names" test "$CV_HASH" = "$(psql_on target postgres portfolio -c \
  "SELECT content_hash FROM cv_reference JOIN content_item ON id = source_item_id WHERE type = 'profile'")"
check "a column setting of our own is restored" has "$TMP/out/schema-target" "n_distinct=10"
check "four roles were compared" test "$(grep -c '^portfolio_' "$TMP/out/roles-of-source")" -ge 4
psql_on target neondb_owner postgres -f - <"$ROOT/tooling/staging/neon-roles.sql" >"$TMP/out/roles-after"
migrate target >"$TMP/out/migrate-target"
check "the next migration run finds nothing to do" has "$TMP/out/migrate-target" "nothing to apply"

# The CLI wants a terminal: `script` gives it one (BSD and util-linux differ).
post_restore() {
  local command="node $ROOT/apps/api/dist/cli/admin.js post-restore --deployed-version 50"
  export ADMIN_DATABASE_URL AUTH_ORIGIN=http://localhost BETTER_AUTH_SECRET
  ADMIN_DATABASE_URL="$(url_of target portfolio_admin)"
  BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
  if script --version >/dev/null 2>&1; then
    script -qec "$command" /dev/null
  else
    # shellcheck disable=SC2086 # the command's words
    script -q /dev/null $command
  fi
}
EPOCH="$(psql_on target postgres portfolio -c "SELECT db_epoch FROM site_state")"
post_restore >"$TMP/out/post-restore" 2>&1 </dev/null || true
check "post-restore: 45 restored, 50 deployed, 51 next" test 51 = \
  "$(psql_on target postgres portfolio -c "SELECT content_version FROM site_state")"
refute "post-restore: a new epoch" test "$EPOCH" = "$(psql_on target postgres portfolio -c "SELECT db_epoch FROM site_state")"

restore r-again "$KEY" normal restore "$FULL" &
restore media-again "$KEY" normal -v "$TMP/recovered:/recovered" -- \
  restore "$FULL" --job-sha256 lost --media-only --recover-media /recovered &
mkdir "$TMP/rekeyed"
chmod a+rwX "$TMP/rekeyed"
restore rekeyed "$NEW_KEY" pair -v "$TMP/rekeyed:/recovered" -- \
  restore "$(logged pair.rekeyed backup)" --job-sha256 "$(logged pair.rekeyed marker_sha256)" \
  --media-only --recover-media /recovered &
wait
check "a backup made after a change of key needs only the new one" diff -r "$TMP/media" "$TMP/rekeyed"
refused again "the database on 127.0.0.1 already holds tables"
check "media alone can be recovered, and repeated" exited media-again 0
refute "no output holds row content, a password or a key" \
  grep -rqE "$CANARY|test-secret|neon-password|AGE-SECRET-KEY" "$TMP/out"

echo "== An image deleted during a backup"
cp -R "$TMP/media" "$TMP/media-deleted"
rm -r "$TMP/media-deleted/masters/$SECOND.webp" "$TMP/media-deleted/variants/$SECOND"
export MEDIA="$TMP/media-deleted"
backup deleted -e SHIM_MATCH='copy --files-from-raw' -e SHIM_ACTION=delete \
  -e SHIM_IMAGE="${SECOND%-*}"
check "that run fails: its dump names the image" has "$TMP/out/deleted" image_missing_or_damaged
check "it leaves no marker" no_marker deleted
backup deleted.retry -e CLOUD_RUN_TASK_ATTEMPT=1
check "the job's retry completes, without that image" jq -e \
  '.images.count == 3' "$(marker_of deleted "$(logged deleted.retry backup)")"

if [ -s "$FAILED" ]; then
  echo "== $(wc -l <"$FAILED") checks failed"
  exit 1
fi
echo "== All checks passed in $SECONDS s"
