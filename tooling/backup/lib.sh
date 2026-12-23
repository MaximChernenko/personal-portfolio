# shellcheck shell=bash
# shellcheck disable=SC2034 # the constants are read by the scripts that source this
# What backup.sh and restore.sh share (story 11.7; AD-21): the scratch
# PostgreSQL a dump is proven in, the image names a dump holds, and quiet
# access to the storage. Sourced, never run. The caller sets WORK, a private
# folder it deletes on exit.
#
# Callers run under `set -e`, which bash ignores inside `if`, `&&` and `||`:
# every function here that can fail in the middle returns explicitly.

# One byte order for sort, comm and the checksum over the image list.
export LC_ALL=C

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RECIPIENT="$HERE/recipient.txt"
DUMP_NAME="portfolio.dump.age"
MARKER_NAME="complete.json"
MARKER_FORMAT=1
# db/<this>/ is one backup, named after its start in UTC.
BACKUP_PATTERN='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}Z$'

# rclone with no configuration file: the remotes come from the environment.
# Its messages go to $WORK/rclone.log, never to a log someone else reads.
storage() {
  rclone --config "" --log-level ERROR --log-file "$WORK/rclone.log" "$@"
}

# The HTTP status of the last failed storage call, for a log line.
storage_status() {
  { grep -oE '(StatusCode: |Error |status code )[0-9]{3}' "$WORK/rclone.log" 2>/dev/null || true; } |
    tail -n 1 | grep -oE '[0-9]{3}$' || echo unknown
}

sha256_of() { sha256sum "$1" | cut -d' ' -f1; }
size_of() { stat -c %s "$1"; }

# A throwaway server that only this container's user can reach: a Unix socket
# in $WORK, no TCP port. Its output is discarded, because it can quote rows.
scratch_start() {
  mkdir -m 0700 "$WORK/socket" || return
  initdb -D "$WORK/scratch" -U postgres -A trust -E UTF8 --no-locale \
    --no-sync >/dev/null 2>&1 || return
  pg_ctl -D "$WORK/scratch" -w -l /dev/null -o "-k '$WORK/socket' -c listen_addresses='' \
    -c fsync=off -c full_page_writes=off -c shared_buffers=32MB \
    -c dynamic_shared_memory_type=mmap -c max_connections=10" \
    start >/dev/null 2>&1 || return
  # The names the dump's owners and grants refer to. The real roles come from
  # tooling/staging/*.sql.
  scratch psql -d postgres >/dev/null 2>&1 <<'SQL'
CREATE ROLE portfolio_migrator;
CREATE ROLE portfolio_api;
CREATE ROLE portfolio_admin;
CREATE ROLE portfolio_backup;
CREATE DATABASE portfolio OWNER portfolio_migrator;
SQL
}

scratch_stop() {
  [ -f "$WORK/scratch/postmaster.pid" ] || return 0
  pg_ctl -D "$WORK/scratch" -m immediate -w stop >/dev/null 2>&1 || true
}

# Runs a PostgreSQL tool against the scratch server, whatever PG* variables
# the environment holds.
scratch() {
  local tool="$1"
  shift
  local options=()
  [ "$tool" != psql ] || options=(-X -qAt -v ON_ERROR_STOP=1)
  env -u PGPASSWORD -u PGSSLMODE -u PGSSLROOTCERT -u PGSERVICE \
    PGHOST="$WORK/socket" PGPORT=5432 PGUSER=postgres PGDATABASE=portfolio \
    "$tool" "${options[@]}" "$@"
}

# Loads a dump in one transaction, as the role that owns the database; the
# first error undoes everything. $1 runs a tool against the target.
load_dump() {
  local target="$1" dump="$2"
  "$target" pg_restore --dbname=portfolio --role=portfolio_migrator \
    --exit-on-error --single-transaction "$dump" >/dev/null 2>&1
}

# The rows a dump must not carry. Reading each table by name also fails when a
# migration has renamed one, so pg_dump's exclusion can never miss silently.
excluded_rows() {
  scratch psql -c "SELECT (SELECT count(*) FROM public.session)
    + (SELECT count(*) FROM public.session_mfa)
    + (SELECT count(*) FROM public.verification)
    + (SELECT count(*) FROM public.\"rateLimit\")
    + (SELECT count(*) FROM public.totp_claim)" 2>/dev/null
}

last_migration() {
  scratch psql -c "SELECT max(name) FROM portfolio_migrations.applied" 2>/dev/null
}

content_version() {
  scratch psql -c "SELECT content_version FROM public.site_state" 2>/dev/null
}

# The object names of every image in the dump (AD-16), sorted.
image_names() {
  scratch psql -c "
    SELECT 'masters/' || id || '-' || content_hash || '.webp'
      FROM public.media_asset WHERE state = 'ready'
    UNION ALL
    SELECT 'variants/' || id || '-' || content_hash || '/' || variant || '.webp'
      FROM public.media_asset CROSS JOIN unnest(variant_widths) AS variant
     WHERE state = 'ready'" 2>/dev/null | sort
}

# Every object of the backup bucket as `path<TAB>size`, sorted.
stored_objects() {
  storage lsf --recursive --files-only --fast-list --format ps \
    --separator $'\t' "$BACKUP_REMOTE" | sort
}

# Where the images encrypted to one public key ($1) are: media/<key id>. A
# stored image can never be replaced, so after a change of key the images are
# stored again under the new one, and no backup can need two keys.
image_folder() {
  echo "media/$(printf '%s' "$1" | sha256sum | cut -c1-16)"
}

# Joins image names ($1) with the stored objects ($2): `name<TAB>size` for each
# image that is stored, encrypted, as $IMAGES/<name>.age. An empty object
# counts as missing.
stored_images() {
  awk -F '\t' -v folder="$IMAGES/" 'NR == FNR { size[$1] = $2; next }
    size[folder $1 ".age"] > 0 { print $1 "\t" size[folder $1 ".age"] }' \
    "$2" "$1"
}

# A master's name ends in its own SHA-256; a variant's name proves nothing.
image_matches() {
  local name="$1" file="$2" hash
  [ -s "$file" ] || return 1
  case "$name" in
  masters/*)
    hash="${name##*-}"
    [ "$(sha256_of "$file")" = "${hash%.webp}" ]
    ;;
  esac
}
