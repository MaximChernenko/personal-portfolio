#!/usr/bin/env bash
# One backup (story 11.7; AD-21): the database and every image it names,
# encrypted, into a bucket at another provider. Runs as a Cloud Run job every
# 12 hours (tooling/staging/provision.sh backup), with no state of its own.
#
#   dump -> restore the dump into a scratch PostgreSQL -> encrypt and upload it
#   -> upload the images the bucket does not hold -> check that it holds all of
#   them -> write complete.json -> log its SHA-256 -> ping the monitor
#
# complete.json is written last, so a run that stops anywhere before it leaves
# a folder restore.sh refuses, and sends no ping. The next run starts a new
# folder and reuses the images already stored. Two runs at once are harmless:
# each has its own folder, and the bucket's lock lets nobody replace an object.
# Images are copied after the dump without pausing the API: an image never
# changes, and the Owner deletes only one that nothing uses (AD-16). One deleted
# between the two is named by the dump and gone from the bucket, so that run
# fails; the job's retry starts from a new dump, which does not name it.
#
# Environment:
#   BACKUP_DB_HOST      the direct (non-pooled) database host
#   BACKUP_DB_PASSWORD  portfolio_backup's password
#   BACKUP_DB_PORT, BACKUP_DB_NAME, BACKUP_DB_USER, BACKUP_DB_SSLMODE
#                       default 5432, portfolio, portfolio_backup, verify-full
#   BACKUP_REMOTE       where backups go, an rclone path: r2:<bucket>
#   MEDIA_REMOTE        where the images are: gcs:<bucket>
#   RCLONE_CONFIG_R2_ENDPOINT, _ACCESS_KEY_ID, _SECRET_ACCESS_KEY
#   PING_URL            the monitor's address, requested after a success
#
# The log holds step names, counts, sizes, ids, checksums and exit codes. What
# the database tools print is discarded, because their errors can quote rows.
set -euo pipefail
umask 077

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

# How many images are held in memory at once.
BATCH=50

STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
BACKUP="${STARTED_AT//:/-}"
RUN_ID="${CLOUD_RUN_EXECUTION:-local-$(od -An -N4 -tx1 /dev/urandom | tr -d ' ')}-${CLOUD_RUN_TASK_ATTEMPT:-0}"
STEP="configuration"
COMPLETE=0
WORK="$(mktemp -d)"

# The log, whatever a failing command's own output was redirected to: bash
# runs the exit handler with that redirection still in place.
exec 3>&1

# log <severity> <event> [<key> <value>]...: one JSON line.
log() {
  local severity="$1" event="$2"
  shift 2
  jq -cn --arg severity "$severity" --arg event "$event" --arg run_id "$RUN_ID" '
    {severity: $severity, event: $event, run_id: $run_id}
    + ($ARGS.positional as $a
      | [range(0; $a | length; 2)
        | {key: $a[.], value: ($a[. + 1] | if test("^[0-9]{1,15}$") then tonumber else . end)}]
      | from_entries)' --args "$@" >&3
}

# Names the step a failure belongs to.
step() {
  STEP="$1"
  log INFO backup.step step "$STEP"
}

fail() {
  log ERROR backup.error step "$STEP" "$@"
  exit 1
}

finish() {
  local code=$?
  trap - EXIT
  # Nothing here may stop the last log line.
  set +e
  scratch_stop
  rm -rf "$WORK" 2>/dev/null
  if [ "$COMPLETE" != 1 ]; then
    [ "$code" != 0 ] || code=1
    log ERROR backup.failed step "$STEP" exit_code "$code"
  fi
  exit "$code"
}
trap finish EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

for name in BACKUP_DB_HOST BACKUP_DB_PASSWORD BACKUP_REMOTE MEDIA_REMOTE PING_URL; do
  [ -n "${!name:-}" ] || fail reason missing_variable variable "$name"
done
# Only the commands that need them see these two.
declare +x BACKUP_DB_PASSWORD PING_URL
PUBLIC_KEY="$(grep -E '^age1[a-z0-9]{58}$' "$RECIPIENT" || true)"
[[ "$PUBLIC_KEY" =~ ^age1[a-z0-9]{58}$ ]] || fail reason no_single_public_key
IMAGES="$(image_folder "$PUBLIC_KEY")"

# The system's certificates, which libpq accepts with verify-full only.
SOURCE_SSLMODE="${BACKUP_DB_SSLMODE:-verify-full}"
SOURCE_CA=""
[ "$SOURCE_SSLMODE" != verify-full ] || SOURCE_CA=system
source_db() {
  PGHOST="$BACKUP_DB_HOST" PGPORT="${BACKUP_DB_PORT:-5432}" \
    PGDATABASE="${BACKUP_DB_NAME:-portfolio}" \
    PGUSER="${BACKUP_DB_USER:-portfolio_backup}" PGPASSWORD="$BACKUP_DB_PASSWORD" \
    PGSSLMODE="$SOURCE_SSLMODE" PGSSLROOTCERT="$SOURCE_CA" \
    PGCONNECT_TIMEOUT=30 "$@"
}

encrypt() { age --encrypt --recipient "$PUBLIC_KEY" --output "$2" "$1"; }

step connect
source_db psql -X -qAt -c "SELECT 1" >/dev/null 2>&1

step dump
source_db pg_dump --format=custom --lock-wait-timeout=30s \
  --exclude-table-data=public.session \
  --exclude-table-data=public.session_mfa \
  --exclude-table-data=public.verification \
  --exclude-table-data='public."rateLimit"' \
  --exclude-table-data=public.totp_claim \
  --file="$WORK/dump" >/dev/null 2>&1

step scratch_restore
scratch_start
load_dump scratch "$WORK/dump"
[ "$(excluded_rows)" = 0 ] || fail reason excluded_rows_in_dump
MIGRATION="$(last_migration)"
VERSION="$(content_version)"
[ -n "$MIGRATION" ] && [ -n "$VERSION" ] || fail reason empty_database
image_names >"$WORK/names"

step upload_dump
encrypt "$WORK/dump" "$WORK/$DUMP_NAME"
rm "$WORK/dump"
DUMP_SIZE="$(size_of "$WORK/$DUMP_NAME")"
DUMP_SHA256="$(sha256_of "$WORK/$DUMP_NAME")"
storage copyto --immutable "$WORK/$DUMP_NAME" "$BACKUP_REMOTE/db/$BACKUP/$DUMP_NAME" ||
  fail reason upload_refused http_status "$(storage_status)"
log INFO backup.dump_uploaded backup "$BACKUP" size "$DUMP_SIZE" sha256 "$DUMP_SHA256"

step upload_images
stored_objects >"$WORK/stored" || fail reason list_refused http_status "$(storage_status)"
stored_images "$WORK/names" "$WORK/stored" | cut -f1 >"$WORK/present"
comm -23 "$WORK/names" "$WORK/present" >"$WORK/missing"
log INFO backup.images named "$(wc -l <"$WORK/names")" missing "$(wc -l <"$WORK/missing")"
split -l "$BATCH" "$WORK/missing" "$WORK/batch."
for batch in "$WORK"/batch.*; do
  [ -e "$batch" ] || continue
  # rclone passes over a listed file that does not exist, so each one is
  # checked here: a stored image can never be corrected.
  storage copy --files-from-raw "$batch" --no-traverse "$MEDIA_REMOTE" "$WORK/plain" ||
    fail reason download_refused http_status "$(storage_status)"
  while IFS= read -r name; do
    image_matches "$name" "$WORK/plain/$name" || fail reason image_missing_or_damaged image "$name"
    mkdir -p "$WORK/sealed/$IMAGES/$(dirname "$name")"
    encrypt "$WORK/plain/$name" "$WORK/sealed/$IMAGES/$name.age"
  done <"$batch"
  # A refusal is not the end: another run may have stored the same image a
  # moment ago. The next step decides from what the bucket holds.
  storage copy --ignore-existing --no-traverse "$WORK/sealed" "$BACKUP_REMOTE" ||
    log WARNING backup.images_refused http_status "$(storage_status)"
  rm -rf "$WORK/plain" "$WORK/sealed"
done

step verify
stored_objects >"$WORK/stored" || fail reason list_refused http_status "$(storage_status)"
grep -qxF "db/$BACKUP/$DUMP_NAME"$'\t'"$DUMP_SIZE" "$WORK/stored" || fail reason dump_not_stored
stored_images "$WORK/names" "$WORK/stored" >"$WORK/images"
IMAGE_COUNT="$(wc -l <"$WORK/images")"
[ "$IMAGE_COUNT" = "$(wc -l <"$WORK/names")" ] ||
  fail reason images_not_stored missing "$(($(wc -l <"$WORK/names") - IMAGE_COUNT))"

step complete
jq -n --argjson format "$MARKER_FORMAT" --arg run_id "$RUN_ID" \
  --arg started_at "$STARTED_AT" --arg finished_at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg last_migration "$MIGRATION" --argjson content_version "$VERSION" \
  --arg dump "$DUMP_NAME" --argjson dump_size "$DUMP_SIZE" --arg dump_sha256 "$DUMP_SHA256" \
  --argjson image_count "$IMAGE_COUNT" --arg images_sha256 "$(sha256_of "$WORK/images")" '
  {$format, $run_id, $started_at, $finished_at, $last_migration, $content_version,
   dump: {name: $dump, size: $dump_size, sha256: $dump_sha256},
   images: {count: $image_count, sha256: $images_sha256}}' >"$WORK/$MARKER_NAME"
storage copyto --immutable "$WORK/$MARKER_NAME" "$BACKUP_REMOTE/db/$BACKUP/$MARKER_NAME" ||
  fail reason marker_refused http_status "$(storage_status)"
COMPLETE=1
log INFO backup.complete backup "$BACKUP" marker_sha256 "$(sha256_of "$WORK/$MARKER_NAME")" \
  last_migration "$MIGRATION" content_version "$VERSION" images "$IMAGE_COUNT" seconds "$SECONDS"

# The backup is complete whatever happens now. A lost ping can only cause a
# false alert, never hide a missing backup. The address goes in on stdin.
STEP="ping"
if printf 'url = "%s"\n' "$PING_URL" |
  curl --config - --fail --silent --output /dev/null --max-time 10 --retry 3; then
  log INFO backup.pinged
else
  log WARNING backup.ping_failed
fi
