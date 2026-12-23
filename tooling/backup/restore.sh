#!/usr/bin/env bash
# Lists and restores backups (story 11.7; AD-21; docs/operations.md, "Backup
# and restore"). Run by the Owner, from the same image as the job, with a
# read-only token for the backup bucket.
#
#   restore.sh list
#   restore.sh restore <backup> [--job-sha256 <sha256 | lost>]
#       [--recover-database <host>] [--recover-media <rclone path>]
#       [--media-only]
#
# `restore` proves the whole backup before it writes anything: the marker, the
# dump's size and checksum, the dump itself in a scratch PostgreSQL, the list
# of images, and every image decrypted, each master against its own hash. Only
# then does it load the dump.
#
# Without a --recover option it writes to a PostgreSQL on this container's
# loopback address only (run it with `--network container:<postgres>`), and
# the images are checked and thrown away: that is the rehearsal. The recovery
# options name a real target:
#   --recover-database  another host, as a role that may SET ROLE to
#                       portfolio_migrator (Neon: neondb_owner)
#   --recover-media     a bucket that gets the decrypted images
#   --media-only        leaves every database alone
# They need --job-sha256: the marker's SHA-256 as the job logged it, or `lost`
# when Google Cloud and its logs are gone.
#
# The target database needs its four roles first (tooling/staging/*.sql) and
# must hold no table.
#
# Environment:
#   BACKUP_REMOTE              r2:<bucket>
#   RCLONE_CONFIG_R2_ENDPOINT  https://<account id>.r2.cloudflarestorage.com
#   TARGET_PORT, TARGET_USER   default 5432; postgres, or neondb_owner with
#                              --recover-database
#   TARGET_SSLMODE             --recover-database: default verify-full
#   RCLONE_CONFIG_GCS_ACCESS_TOKEN  --recover-media: a short-lived token
# Asked for at a hidden prompt: the bucket's token, unless it is in the
# environment; the age private key, always; the target's password, with
# --recover-database.
set -euo pipefail
umask 077

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

WORK="$(mktemp -d)"
finish() {
  local code=$?
  trap - EXIT
  set +e
  revoke_owner_role
  scratch_stop
  rm -rf "$WORK"
  exit "$code"
}

die() {
  echo "restore: $*" >&2
  exit 1
}
usage() {
  sed -n '6,9p' "${BASH_SOURCE[0]}" | sed 's/^# *//' >&2
  exit 2
}
say() { echo "== $*"; }
passed() { echo "ok  $*"; }

GRANTED=0
TARGET_HOST=127.0.0.1
TARGET_PASSWORD=""

target() {
  PGHOST="$TARGET_HOST" PGPORT="${TARGET_PORT:-5432}" PGDATABASE=portfolio \
    PGUSER="$TARGET_USER" PGPASSWORD="$TARGET_PASSWORD" \
    PGSSLMODE="$TARGET_SSLMODE" PGSSLROOTCERT="$TARGET_CA" \
    PGCONNECT_TIMEOUT=30 "$@"
}
target_sql() { target psql -X -qAt -v ON_ERROR_STOP=1 -c "$1"; }

# The loading role may act as the database's owner for the restore only (as in
# neon-roles.sql).
revoke_owner_role() {
  [ "$GRANTED" = 1 ] || return 0
  GRANTED=0
  target_sql "REVOKE portfolio_migrator FROM CURRENT_USER" >/dev/null 2>&1 ||
    echo "restore: run REVOKE portfolio_migrator FROM $TARGET_USER on $TARGET_HOST by hand" >&2
}

trap finish EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

hidden() { # hidden <variable> <prompt>
  local value
  IFS= read -rs -p "$2: " value || true
  echo >&2
  [ -n "$value" ] || die "nothing was entered"
  printf -v "$1" '%s' "$value"
}

storage_credentials() {
  [ -n "${BACKUP_REMOTE:-}" ] || die "BACKUP_REMOTE is not set"
  case "$BACKUP_REMOTE" in
  r2:*)
    [ -n "${RCLONE_CONFIG_R2_ENDPOINT:-}" ] || die "RCLONE_CONFIG_R2_ENDPOINT is not set"
    [ -n "${RCLONE_CONFIG_R2_ACCESS_KEY_ID:-}" ] ||
      hidden RCLONE_CONFIG_R2_ACCESS_KEY_ID "Backup bucket, access key id"
    [ -n "${RCLONE_CONFIG_R2_SECRET_ACCESS_KEY:-}" ] ||
      hidden RCLONE_CONFIG_R2_SECRET_ACCESS_KEY "Backup bucket, secret access key"
    export RCLONE_CONFIG_R2_ACCESS_KEY_ID RCLONE_CONFIG_R2_SECRET_ACCESS_KEY
    ;;
  esac
}

storage_failed() { die "$1 (HTTP status $(storage_status))"; }

# Why a marker is not valid for this backup, or nothing. Every value is
# checked for its shape first, so all of them are safe to print.
marker_problem() { # marker_problem <file> <backup>
  jq -rs --arg backup "$2" --arg dump "$DUMP_NAME" --argjson format "$MARKER_FORMAT" '
    def text($pattern): type == "string" and test("\\A(" + $pattern + ")\\z");
    def whole: type == "number" and . >= 0 and . == floor;
    def hash: text("[0-9a-f]{64}");
    def time: text("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z");
    if length != 1 then "not one JSON value" else .[0] |
    if type != "object" then "not an object"
    elif .format != $format then "another format"
    elif (.run_id | text("[a-z0-9-]{1,100}") | not) then "run_id"
    elif (.started_at | time | not) or (.started_at | gsub(":"; "-")) != $backup then "started_at"
    elif (.finished_at | time | not) then "finished_at"
    elif (.last_migration | text("[0-9]{4}_[a-z0-9_]{1,100}[.]sql") | not) then "last_migration"
    elif (.content_version | whole | not) then "content_version"
    elif (.dump | type) != "object" or .dump.name != $dump then "dump.name"
    elif (.dump.size | whole | not) then "dump.size"
    elif (.dump.sha256 | hash | not) then "dump.sha256"
    elif (.images | type) != "object" or (.images.count | whole | not) then "images.count"
    elif (.images.sha256 | hash | not) then "images.sha256"
    else empty end end' "$1" 2>/dev/null || echo "not JSON"
}
marker() { jq -r "$1" "$WORK/$MARKER_NAME"; }

list_backups() {
  storage_credentials
  stored_objects >"$WORK/stored" || storage_failed "the bucket cannot be listed"
  storage copy --include "/db/*/$MARKER_NAME" "$BACKUP_REMOTE" "$WORK/markers" ||
    storage_failed "the markers cannot be read"
  local backup file problem size
  while IFS= read -r backup; do
    if ! [[ "$backup" =~ $BACKUP_PATTERN ]]; then
      printf '%-20s  %s\n' "(another folder)" "not a backup"
      continue
    fi
    file="$WORK/markers/db/$backup/$MARKER_NAME"
    if [ ! -f "$file" ]; then
      printf '%s  incomplete  no %s\n' "$backup" "$MARKER_NAME"
      continue
    fi
    problem="$(marker_problem "$file" "$backup")"
    if [ -n "$problem" ]; then
      printf '%s  incomplete  invalid marker: %s\n' "$backup" "$problem"
      continue
    fi
    size="$(jq -r .dump.size "$file")"
    if ! grep -qxF "db/$backup/$DUMP_NAME"$'\t'"$size" "$WORK/stored"; then
      printf '%s  incomplete  the dump is missing or has another size\n' "$backup"
      continue
    fi
    printf '%s  complete    %s\n' "$backup" "$(jq -r \
      '"content version \(.content_version), \(.last_migration), \(.images.count) images, run \(.run_id)"' "$file")"
  done < <(sed -n 's|^db/\([^/]*\)/.*|\1|p' "$WORK/stored" | sort -u)
}

# One line per table: its name and row count.
row_counts() { # row_counts <scratch | target>
  "$1" psql -X -qAt -v ON_ERROR_STOP=1 2>/dev/null <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind = 'r' AND n.nspname IN ('public', 'portfolio_migrations')
 ORDER BY n.nspname, c.relname
\gexec
SQL
}

check_target() {
  local error state
  # Before anything exists there, a connection error can quote no row.
  if ! error="$(target_sql "SELECT 1" 2>&1 >/dev/null)"; then
    die "cannot connect to the database portfolio on $TARGET_HOST: $error"
  fi
  state="$(target_sql "SELECT
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
        AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f'))
    || ' ' || (SELECT count(*) FROM pg_roles WHERE rolname IN
      ('portfolio_migrator', 'portfolio_api', 'portfolio_admin', 'portfolio_backup'))
    || ' ' || (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = current_database())
    || ' ' || current_setting('server_version_num')::int / 10000")"
  local tables roles owner major
  read -r tables roles owner major <<<"$state"
  [ "$tables" = 0 ] || die "the database on $TARGET_HOST already holds tables; nothing was written"
  [ "$roles" = 4 ] || die "$TARGET_HOST lacks some of the four roles; run the role scripts first"
  [ "$owner" = portfolio_migrator ] || die "the database on $TARGET_HOST is not owned by portfolio_migrator"
  [ "$major" = 18 ] || die "$TARGET_HOST runs PostgreSQL $major, not 18"
}

restore_backup() {
  local backup="${1:-}" job_sha256="" database="" media="" media_only=0
  [[ "$backup" =~ $BACKUP_PATTERN ]] || usage
  shift
  while [ $# -gt 0 ]; do
    case "$1" in
    --media-only)
      media_only=1
      shift
      continue
      ;;
    esac
    [ -n "${2:-}" ] || usage
    case "$1" in
    --job-sha256) job_sha256="$2" ;;
    --recover-database) database="$2" ;;
    --recover-media) media="$2" ;;
    *) usage ;;
    esac
    shift 2
  done
  [[ "$job_sha256" =~ ^([0-9a-f]{64}|lost)?$ ]] || die "--job-sha256 is 64 hex digits, or lost"
  if [ "$media_only" = 1 ]; then
    [ -n "$media" ] && [ -z "$database" ] || die "--media-only goes with --recover-media alone"
  fi
  if [ -n "$database$media" ] && [ -z "$job_sha256" ]; then
    die "a recovery needs --job-sha256: marker_sha256 of the job's backup.complete log line (docs/operations.md), or lost"
  fi

  # A token names a person; without one rclone would look for a service account.
  [ -z "${RCLONE_CONFIG_GCS_ACCESS_TOKEN:-}" ] || export RCLONE_CONFIG_GCS_ENV_AUTH=false

  TARGET_SSLMODE=disable TARGET_CA=""
  storage_credentials
  if [ -n "$database" ]; then
    TARGET_USER="${TARGET_USER:-neondb_owner}"
    TARGET_HOST="$database" TARGET_SSLMODE="$RECOVERY_SSLMODE"
    # The system's certificates, which libpq accepts with verify-full only.
    [ "$TARGET_SSLMODE" != verify-full ] || TARGET_CA=system
    hidden TARGET_PASSWORD "Password of $TARGET_USER on $TARGET_HOST"
  fi
  TARGET_USER="${TARGET_USER:-postgres}"
  local identity
  hidden identity "age private key"
  [[ "$identity" =~ ^AGE-SECRET-KEY-1[A-Z0-9]{58}$ ]] || die "that is not an age private key"
  IMAGES="$(image_folder "$(age-keygen -y <(printf '%s\n' "$identity") 2>/dev/null)")"
  SECONDS=0

  if [ "$media_only" = 0 ]; then
    say "Target: the database portfolio on $TARGET_HOST"
    check_target
    passed "it is empty and has its four roles"
  fi
  if [ -n "$media" ]; then
    storage lsf --max-depth 1 "$media" >/dev/null ||
      storage_failed "$media cannot be read; nothing was written"
  fi

  say "Backup $backup"
  stored_objects >"$WORK/stored" || storage_failed "the bucket cannot be listed"
  grep -q "^db/$backup/$MARKER_NAME"$'\t' "$WORK/stored" ||
    die "$backup is incomplete: it has no $MARKER_NAME; nothing was restored"
  storage copyto "$BACKUP_REMOTE/db/$backup/$MARKER_NAME" "$WORK/$MARKER_NAME" ||
    storage_failed "$MARKER_NAME cannot be read"
  local problem found
  problem="$(marker_problem "$WORK/$MARKER_NAME" "$backup")"
  [ -z "$problem" ] || die "$backup is incomplete: its marker is not valid ($problem); nothing was restored"
  found="$(sha256_of "$WORK/$MARKER_NAME")"
  echo "    run id         $(marker .run_id)"
  echo "    marker SHA-256 $found"
  echo "    started        $(marker .started_at)"
  case "$job_sha256" in
  "") echo "    Compare the run id and the SHA-256 with the job's log before you trust this backup." ;;
  lost) echo "    WARNING: not compared with the job's log. Nothing proves who wrote this backup." ;;
  "$found") passed "the marker is the one the job logged" ;;
  *) die "$backup: the marker is not the one the job logged; nothing was restored" ;;
  esac

  storage copyto "$BACKUP_REMOTE/db/$backup/$DUMP_NAME" "$WORK/$DUMP_NAME" ||
    storage_failed "$backup: the dump cannot be read; nothing was restored"
  [ "$(size_of "$WORK/$DUMP_NAME")" = "$(marker .dump.size)" ] ||
    die "$backup: the dump's size differs from the marker; nothing was restored"
  [ "$(sha256_of "$WORK/$DUMP_NAME")" = "$(marker .dump.sha256)" ] ||
    die "$backup: the dump's SHA-256 differs from the marker; nothing was restored"
  passed "the dump has the size and SHA-256 the marker names"

  decrypt() { age --decrypt --identity <(printf '%s\n' "$identity") --output "$2" "$1" 2>/dev/null; }
  decrypt "$WORK/$DUMP_NAME" "$WORK/dump" || die "$backup: this private key does not open the dump"
  scratch_start || die "the scratch PostgreSQL did not start"
  load_dump scratch "$WORK/dump" || die "$backup: the dump does not restore; nothing was restored"
  [ "$(last_migration)" = "$(marker .last_migration)" ] &&
    [ "$(content_version)" = "$(marker .content_version)" ] ||
    die "$backup: the dump is not the one the marker describes; nothing was restored"
  passed "the dump restores: $(marker .last_migration), content version $(marker .content_version)"

  image_names >"$WORK/names"
  stored_images "$WORK/names" "$WORK/stored" >"$WORK/images"
  [ "$(wc -l <"$WORK/images")" = "$(wc -l <"$WORK/names")" ] ||
    die "$backup: $(($(wc -l <"$WORK/names") - $(wc -l <"$WORK/images"))) images are missing from the bucket; nothing was restored"
  [ "$(wc -l <"$WORK/images")" = "$(marker .images.count)" ] &&
    [ "$(sha256_of "$WORK/images")" = "$(marker .images.sha256)" ] ||
    die "$backup: the images differ from the marker; nothing was restored"
  sed "s|^|$IMAGES/|; s|\$|.age|" "$WORK/names" >"$WORK/sealed-names"
  storage copy --files-from-raw "$WORK/sealed-names" --no-traverse "$BACKUP_REMOTE" "$WORK/sealed" ||
    storage_failed "$backup: the images cannot be read; nothing was restored"
  local name
  mkdir -p "$WORK/images-plain"
  while IFS= read -r name; do
    mkdir -p "$WORK/images-plain/$(dirname "$name")"
    if ! decrypt "$WORK/sealed/$IMAGES/$name.age" "$WORK/images-plain/$name" ||
      ! image_matches "$name" "$WORK/images-plain/$name"; then
      die "$backup: the image $name is damaged; nothing was restored"
    fi
    rm "$WORK/sealed/$IMAGES/$name.age"
  done <"$WORK/names"
  passed "$(marker .images.count) images decrypt; every master matches its SHA-256"

  if [ "$media_only" = 0 ]; then
    say "Loading the dump into $TARGET_HOST"
    target_sql "GRANT portfolio_migrator TO CURRENT_USER WITH INHERIT FALSE, SET TRUE" >/dev/null 2>&1 ||
      die "$TARGET_USER may not act as portfolio_migrator on $TARGET_HOST; nothing was written"
    GRANTED=1
    load_dump target "$WORK/dump" || die "the dump did not load into $TARGET_HOST; it was rolled back"
    row_counts scratch >"$WORK/expected" && [ -s "$WORK/expected" ] || die "the scratch rows cannot be counted"
    # Neon's owner role is not a superuser: count as the tables' owner.
    PGOPTIONS="-c role=portfolio_migrator" row_counts target >"$WORK/loaded" ||
      die "the rows on $TARGET_HOST cannot be counted"
    cmp -s "$WORK/expected" "$WORK/loaded" || die "the rows on $TARGET_HOST differ from the dump"
    revoke_owner_role
    passed "$(wc -l <"$WORK/loaded") tables hold the rows of the dump"
  fi
  if [ -n "$media" ]; then
    say "Copying the images to $media"
    # Never replaces an object: a different one under the same name stops it.
    storage copy --immutable --checksum "$WORK/images-plain" "$media" ||
      storage_failed "the images were not all copied to $media; repeat with --media-only"
    storage check --one-way "$WORK/images-plain" "$media" ||
      storage_failed "the images in $media differ from the backup"
    passed "every image is in $media"
  fi

  say "Done in $((SECONDS / 60)) min $((SECONDS % 60)) s. Data as of $(marker .started_at)."
  [ "$media_only" = 1 ] ||
    echo "Next, before the API takes traffic: later migrations, if any, then \`admin post-restore\` (docs/operations.md, \"After every restore\")."
}

RECOVERY_SSLMODE="${TARGET_SSLMODE:-verify-full}"
case "${1:-}" in
list)
  [ $# = 1 ] || usage
  list_backups
  ;;
restore)
  shift
  restore_backup "$@"
  ;;
*) usage ;;
esac
