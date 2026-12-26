# The backup and restore image (story 11.7; AD-21): PostgreSQL's own tools and
# server, in the major version staging runs, with age and rclone. The job runs
# backup.sh; the Owner runs restore.sh from the same image, so what restores a
# dump is what wrote it. It holds no credential: only the public key in
# recipient.txt, or in the file RECIPIENT names: staging's, until Story 19.4.
# Build context: this folder. Never built by CI
# (tooling/staging/provision.sh backup builds and pushes it).
#
# Both images are pinned by their multi-platform index digests. age, curl and
# jq are Debian's packages, signed by its archive key.
FROM rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 AS rclone

FROM postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42
RUN apt-get update \
  && apt-get install --yes --no-install-recommends age ca-certificates curl jq \
  && rm -rf /var/lib/apt/lists/*
COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/rclone
COPY --chmod=0755 backup.sh restore.sh /opt/backup/
COPY --chmod=0644 lib.sh /opt/backup/
ARG RECIPIENT=recipient.txt
COPY --chmod=0644 ${RECIPIENT} /opt/backup/recipient.txt

# The two rclone remotes, without their credentials: `r2:` is the backup
# bucket (its endpoint and keys come from the environment), `gcs:` the media
# bucket, read as the service account the job runs as.
ENV RCLONE_CONFIG_R2_TYPE=s3 \
  RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
  RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
  RCLONE_CONFIG_GCS_TYPE="google cloud storage" \
  RCLONE_CONFIG_GCS_ENV_AUTH=true \
  RCLONE_CONFIG_GCS_BUCKET_POLICY_ONLY=true \
  RCLONE_CONFIG_GCS_NO_CHECK_BUCKET=true

# PostgreSQL refuses to run as root, and nothing here needs it.
USER postgres
WORKDIR /tmp
# The base image's entrypoint would start a database server.
ENTRYPOINT []
CMD ["/opt/backup/backup.sh"]
