#!/usr/bin/env bash
# Staging provisioning (story 4.1; AD-20, AD-22, AD-23; README "Staging").
# Reviewed, idempotent commands, run by a person with authenticated `gcloud`
# and `gh` sessions once the Google Cloud project (with billing), the Neon
# project and the GitHub repository exist. CI never runs this file.
#
#   tooling/staging/provision.sh gcp      APIs, Artifact Registry and its cleanup
#                                         policy, service accounts, Workload
#                                         Identity Federation, the runtime secret,
#                                         the Cloud Run service, invoker, budget
#   tooling/staging/provision.sh neon     roles and database (neon-roles.sql), then
#                                         stores the runtime URL and, in the
#                                         `staging` environment (created if
#                                         missing), the migration URL
#   tooling/staging/provision.sh probe    deploys a throwaway service, prints how
#                                         Cloud Run forwards X-Forwarded-For,
#                                         -Host and -Proto, then deletes it
#   tooling/staging/provision.sh github   the `staging` environment (main only) and
#                                         the pipeline's variables
#
# Order: gcp, neon, probe, github. Each step can be re-run; `neon` rotates
# both database passwords and `github` keeps an existing export digest. The
# export credential is rotated by tooling/site-release/provision.sh github
# (story 9.15), which also stores it for deploy-site.
#
# Environment:
#   GCP_PROJECT_ID       all steps
#   GITHUB_REPOSITORY    owner/repo; neon, github
#   NEON_DIRECT_HOST     neon: the direct (non-pooled) endpoint host,
#                        ep-<id>.eu-central-1.aws.neon.tech
#   NEON_OWNER_ROLE      neon: the project's owner role, default neondb_owner
#   NEON_OWNER_DATABASE  neon: the database it connects to, default neondb
#   CA_BUNDLE            neon: CA certificates for psql's verify-full, default
#                        /etc/ssl/cert.pem (macOS) or
#                        /etc/ssl/certs/ca-certificates.crt (Debian, Ubuntu)
#   TRUST_PROXY_HOPS     github: the hop count the probe measured
#   BUDGET_AMOUNT        gcp: monthly budget in the billing account's
#                        currency, default 5
#
# Secrets are never printed, passed as arguments or written to files: they
# are read with `read -rs` or generated into variables and piped to the
# command that stores them, or handed to a container as environment
# variables (psql reads PGPASSWORD; no connection string carries one).
set -euo pipefail

REGION="europe-west3"
AR_REPOSITORY="portfolio"
SERVICE="portfolio-api-staging"
SECRET="staging-database-url"
WIF_POOL="github"
WIF_PROVIDER="github-actions"
ENVIRONMENT="staging"
# Placeholder until the first pipeline deploy replaces it.
HELLO_IMAGE="us-docker.pkg.dev/cloudrun/container/hello"
NODE_IMAGE="docker.io/library/node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072"
PSQL_IMAGE="postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

die() {
  echo "provision: $*" >&2
  exit 1
}
step() { echo "== $*"; }
need() {
  local name
  for name in "$@"; do
    [ -n "${!name:-}" ] || die "$name is not set"
  done
}

project_args() { echo "--project=$GCP_PROJECT_ID"; }
sa_email() { echo "$1@$GCP_PROJECT_ID.iam.gserviceaccount.com"; }

ensure_service_account() {
  local name="$1" description="$2"
  if ! gcloud iam service-accounts describe "$(sa_email "$name")" \
    "$(project_args)" >/dev/null 2>&1; then
    gcloud iam service-accounts create "$name" "$(project_args)" \
      --display-name="$description"
  fi
}

# The GitHub `staging` environment, deployable from main only, so no other
# branch's workflow can read its secret. Used by `neon` (before it stores the
# migration URL there) and `github`.
ensure_environment() {
  local repo="$GITHUB_REPOSITORY" policies
  step "Environment $ENVIRONMENT, deployable from main only"
  gh api -X PUT "repos/$repo/environments/$ENVIRONMENT" \
    -F 'deployment_branch_policy[protected_branches]=false' \
    -F 'deployment_branch_policy[custom_branch_policies]=true' >/dev/null
  policies="$(gh api "repos/$repo/environments/$ENVIRONMENT/deployment-branch-policies" \
    --jq '.branch_policies[].name')"
  if ! grep -qx main <<<"$policies"; then
    gh api -X POST "repos/$repo/environments/$ENVIRONMENT/deployment-branch-policies" \
      -f name=main -f type=branch >/dev/null
  fi
}

provision_gcp() {
  need GCP_PROJECT_ID GITHUB_REPOSITORY
  local number repository_id principal_set
  number="$(gcloud projects describe "$GCP_PROJECT_ID" --format='value(projectNumber)')"
  repository_id="$(gh api "repos/$GITHUB_REPOSITORY" --jq .id)"
  principal_set="principalSet://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/$WIF_POOL"

  step "APIs"
  gcloud services enable "$(project_args)" \
    run.googleapis.com artifactregistry.googleapis.com iam.googleapis.com \
    iamcredentials.googleapis.com sts.googleapis.com \
    secretmanager.googleapis.com billingbudgets.googleapis.com \
    cloudresourcemanager.googleapis.com cloudbilling.googleapis.com

  step "Artifact Registry repository $AR_REPOSITORY (immutable tags, cleanup)"
  if ! gcloud artifacts repositories describe "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" >/dev/null 2>&1; then
    gcloud artifacts repositories create "$AR_REPOSITORY" "$(project_args)" \
      --location="$REGION" --repository-format=docker --immutable-tags \
      --description="Portfolio API images (staging)"
  fi
  local policy
  policy="$(mktemp)"
  cat >"$policy" <<'JSON'
[
  {
    "name": "keep-5-most-recent",
    "action": { "type": "Keep" },
    "mostRecentVersions": { "keepCount": 5 }
  },
  {
    "name": "delete-older-than-14-days",
    "action": { "type": "Delete" },
    "condition": { "tagState": "any", "olderThan": "14d" }
  }
]
JSON
  gcloud artifacts repositories set-cleanup-policies "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" --policy="$policy" --no-dry-run
  rm -f "$policy"

  step "Service accounts"
  ensure_service_account gha-image-push "CI: push API images"
  ensure_service_account gha-image-pull "CI: pull API images for migrations"
  ensure_service_account gha-deploy "CI: deploy the staging API"
  ensure_service_account api-staging "Runtime: staging API"

  step "Registry access"
  gcloud artifacts repositories add-iam-policy-binding "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" \
    --member="serviceAccount:$(sa_email gha-image-push)" \
    --role=roles/artifactregistry.writer --condition=None >/dev/null
  gcloud artifacts repositories add-iam-policy-binding "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" \
    --member="serviceAccount:$(sa_email gha-image-pull)" \
    --role=roles/artifactregistry.reader --condition=None >/dev/null
  # Cloud Run's deploy documentation requires the deployer to read the
  # image's repository.
  gcloud artifacts repositories add-iam-policy-binding "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" \
    --member="serviceAccount:$(sa_email gha-deploy)" \
    --role=roles/artifactregistry.reader --condition=None >/dev/null

  step "Deploy rights: run.developer, and actAs on the runtime account only"
  gcloud projects add-iam-policy-binding "$GCP_PROJECT_ID" \
    --member="serviceAccount:$(sa_email gha-deploy)" \
    --role=roles/run.developer --condition=None >/dev/null
  gcloud iam service-accounts add-iam-policy-binding "$(sa_email api-staging)" \
    "$(project_args)" --member="serviceAccount:$(sa_email gha-deploy)" \
    --role=roles/iam.serviceAccountUser --condition=None >/dev/null

  step "Workload Identity Federation: pool $WIF_POOL, provider $WIF_PROVIDER"
  if ! gcloud iam workload-identity-pools describe "$WIF_POOL" \
    "$(project_args)" --location=global >/dev/null 2>&1; then
    gcloud iam workload-identity-pools create "$WIF_POOL" "$(project_args)" \
      --location=global --display-name="GitHub Actions"
  fi
  # Only pushes to main of this repository (by immutable id) get a token.
  local condition="assertion.repository_id == '$repository_id' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'push'"
  local mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_id=assertion.repository_id,attribute.environment=assertion.environment,attribute.ref=assertion.ref"
  if gcloud iam workload-identity-pools providers describe "$WIF_PROVIDER" \
    "$(project_args)" --location=global --workload-identity-pool="$WIF_POOL" \
    >/dev/null 2>&1; then
    gcloud iam workload-identity-pools providers update-oidc "$WIF_PROVIDER" \
      "$(project_args)" --location=global --workload-identity-pool="$WIF_POOL" \
      --attribute-mapping="$mapping" --attribute-condition="$condition"
  else
    gcloud iam workload-identity-pools providers create-oidc "$WIF_PROVIDER" \
      "$(project_args)" --location=global --workload-identity-pool="$WIF_POOL" \
      --issuer-uri="https://token.actions.githubusercontent.com" \
      --attribute-mapping="$mapping" --attribute-condition="$condition"
  fi
  # The image job (no environment) may push; only `staging` environment jobs
  # may pull for migrations or deploy.
  gcloud iam service-accounts add-iam-policy-binding "$(sa_email gha-image-push)" \
    "$(project_args)" --role=roles/iam.workloadIdentityUser --condition=None \
    --member="$principal_set/attribute.repository/$GITHUB_REPOSITORY" >/dev/null
  local account
  for account in gha-image-pull gha-deploy; do
    gcloud iam service-accounts add-iam-policy-binding "$(sa_email "$account")" \
      "$(project_args)" --role=roles/iam.workloadIdentityUser --condition=None \
      --member="$principal_set/attribute.environment/$ENVIRONMENT" >/dev/null
  done

  step "Secret $SECRET (no version yet: \`provision.sh neon\` adds it)"
  if ! gcloud secrets describe "$SECRET" "$(project_args)" >/dev/null 2>&1; then
    gcloud secrets create "$SECRET" "$(project_args)" \
      --replication-policy=user-managed --locations="$REGION"
  fi
  gcloud secrets add-iam-policy-binding "$SECRET" "$(project_args)" \
    --member="serviceAccount:$(sa_email api-staging)" \
    --role=roles/secretmanager.secretAccessor --condition=None >/dev/null

  step "Cloud Run service $SERVICE (placeholder image until the first deploy)"
  if ! gcloud run services describe "$SERVICE" "$(project_args)" \
    --region="$REGION" >/dev/null 2>&1; then
    gcloud run deploy "$SERVICE" "$(project_args)" --region="$REGION" \
      --image="$HELLO_IMAGE" --service-account="$(sa_email api-staging)" \
      --cpu=1 --memory=512Mi --min-instances=0 --max-instances=1 \
      --concurrency=80 --timeout=30 --cpu-throttling \
      --no-allow-unauthenticated --quiet
  fi
  # The public origin of the static CMS: AD-15's policies, not IAM, guard it.
  gcloud run services add-iam-policy-binding "$SERVICE" "$(project_args)" \
    --region="$REGION" --member=allUsers --role=roles/run.invoker \
    --condition=None >/dev/null

  step "Budget alert (alerts are not a cap)"
  local billing
  billing="$(gcloud billing projects describe "$GCP_PROJECT_ID" \
    --format='value(billingAccountName)')"
  billing="${billing#billingAccounts/}"
  [ -n "$billing" ] || die "the project has no billing account"
  if [ -z "$(gcloud billing budgets list --billing-account="$billing" \
    --filter="displayName=portfolio-staging" --format='value(name)')" ]; then
    gcloud billing budgets create --billing-account="$billing" \
      --display-name="portfolio-staging" \
      --budget-amount="${BUDGET_AMOUNT:-5}" \
      --filter-projects="projects/$GCP_PROJECT_ID" \
      --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 \
      --threshold-rule=percent=1.0 \
      --threshold-rule=percent=1.0,basis=forecasted-spend
  fi

  cat <<EOF
== Done. One manual step left: set the Cloud Run spend cap to \$5 for this
project in the Google Cloud console (gcloud has no flag for it). It does not
fully cover egress without Direct VPC egress (README "Staging > Cost").
EOF
}

provision_neon() {
  need GCP_PROJECT_ID GITHUB_REPOSITORY NEON_DIRECT_HOST
  case "$NEON_DIRECT_HOST" in
  ep-*.neon.tech) ;;
  *) die "NEON_DIRECT_HOST must be the direct endpoint host (ep-….neon.tech)" ;;
  esac
  case "$NEON_DIRECT_HOST" in
  *-pooler.*) die "NEON_DIRECT_HOST must be the direct host, not the pooler" ;;
  esac
  local pooled_host="${NEON_DIRECT_HOST/./-pooler.}"

  # Before any password changes: the migration URL is stored there below.
  ensure_environment

  local PGHOST="$NEON_DIRECT_HOST"
  local PGUSER="${NEON_OWNER_ROLE:-neondb_owner}"
  local PGDATABASE="${NEON_OWNER_DATABASE:-neondb}"
  local PGSSLMODE="verify-full"
  # The postgres image has no CA store, so the host's bundle is mounted.
  local bundle="${CA_BUNDLE:-}"
  if [ -z "$bundle" ]; then
    for bundle in /etc/ssl/cert.pem /etc/ssl/certs/ca-certificates.crt; do
      [ -f "$bundle" ] && break
    done
  fi
  [ -f "$bundle" ] || die "no CA bundle found; set CA_BUNDLE"
  local PGPASSWORD
  echo "Password of the Neon role $PGUSER (not echoed):"
  read -rs PGPASSWORD
  [ -n "$PGPASSWORD" ] || die "no password given"
  export PGHOST PGUSER PGDATABASE PGSSLMODE PGPASSWORD
  PORTFOLIO_MIGRATOR_PASSWORD="$(openssl rand -hex 32)"
  PORTFOLIO_API_PASSWORD="$(openssl rand -hex 32)"
  export PORTFOLIO_MIGRATOR_PASSWORD PORTFOLIO_API_PASSWORD

  step "Roles and database (neon-roles.sql, run by psql from $PSQL_IMAGE)"
  # Every connection setting is an environment variable: psql's command
  # line carries no password.
  docker run --rm -i -v "$bundle:/tmp/ca.pem:ro" -e PGSSLROOTCERT=/tmp/ca.pem \
    -e PGHOST -e PGUSER -e PGDATABASE -e PGSSLMODE -e PGPASSWORD \
    -e PORTFOLIO_MIGRATOR_PASSWORD -e PORTFOLIO_API_PASSWORD \
    "$PSQL_IMAGE" psql -X -f - <"$HERE/neon-roles.sql"
  unset PGPASSWORD

  step "Runtime URL (pooled host, portfolio_api) -> Secret Manager $SECRET"
  printf 'postgresql://portfolio_api:%s@%s/portfolio?sslmode=verify-full' \
    "$PORTFOLIO_API_PASSWORD" "$pooled_host" |
    gcloud secrets versions add "$SECRET" "$(project_args)" --data-file=-
  step "Migration URL (direct host, portfolio_migrator) -> GitHub secret"
  printf 'postgresql://portfolio_migrator:%s@%s/portfolio?sslmode=verify-full' \
    "$PORTFOLIO_MIGRATOR_PASSWORD" "$NEON_DIRECT_HOST" |
    gh secret set STAGING_MIGRATION_DATABASE_URL --repo "$GITHUB_REPOSITORY" \
      --env "$ENVIRONMENT"
  unset PORTFOLIO_MIGRATOR_PASSWORD PORTFOLIO_API_PASSWORD
  cat <<EOF
== Done. Both passwords changed. Instances started from now on read the new
runtime URL (\`$SECRET:latest\`); once a new revision serves, destroy the
older secret versions: gcloud secrets versions list $SECRET --project=$GCP_PROJECT_ID
EOF
}

provision_probe() {
  need GCP_PROJECT_ID
  # Echoes the forwarded headers and the socket peer. Throwaway and deleted
  # on any exit; nothing like it exists in product code.
  local script='require("http").createServer((q,s)=>{s.setHeader("content-type","application/json");s.end(JSON.stringify({xff:q.headers["x-forwarded-for"]??null,host:q.headers.host??null,xfh:q.headers["x-forwarded-host"]??null,xfp:q.headers["x-forwarded-proto"]??null,peer:q.socket.remoteAddress}))}).listen(process.env.PORT)'
  step "Deploying ip-probe"
  # Installed first, so even a failed deploy or curl removes the public
  # echo service.
  trap 'echo "== Deleting ip-probe"; gcloud run services delete ip-probe --project="$GCP_PROJECT_ID" --region="$REGION" --quiet || echo "provision: delete ip-probe by hand" >&2' EXIT
  gcloud run deploy ip-probe "$(project_args)" --region="$REGION" \
    --image="$NODE_IMAGE" --command=node --args="^@^-e@$script" \
    --service-account="$(sa_email api-staging)" \
    --cpu=1 --memory=512Mi --min-instances=0 --max-instances=1 \
    --cpu-throttling --allow-unauthenticated --quiet >/dev/null
  local url
  url="$(gcloud run services describe ip-probe "$(project_args)" \
    --region="$REGION" --format='value(status.url)')"
  echo "Without a client header:"
  curl -fsS "$url/"
  echo
  echo "With X-Forwarded-For: 6.6.6.6"
  curl -fsS -H "X-Forwarded-For: 6.6.6.6" "$url/"
  echo
  echo "With X-Forwarded-Host: evil.example and X-Forwarded-Proto: http"
  curl -fsS -H "X-Forwarded-Host: evil.example" -H "X-Forwarded-Proto: http" "$url/"
  echo
  cat <<'EOF'
== Read the lines: if the first `xff` is your public IP alone and the
second is "6.6.6.6, <your public IP>", Cloud Run appends the client address as
the rightmost entry and TRUST_PROXY_HOPS is 1. Anything else: do not guess;
record the output and decide from it (README "Staging > Proxy trust"). Record
`xfh` and `xfp` from the third line too: with TRUST_PROXY_HOPS > 0 Fastify
takes request.host and request.protocol from them.
EOF
}

provision_github() {
  need GCP_PROJECT_ID GITHUB_REPOSITORY TRUST_PROXY_HOPS
  [[ "$TRUST_PROXY_HOPS" =~ ^[0-9]$ ]] || die "TRUST_PROXY_HOPS must be 0-9"
  local number url repo="$GITHUB_REPOSITORY"
  number="$(gcloud projects describe "$GCP_PROJECT_ID" --format='value(projectNumber)')"
  url="$(gcloud run services describe "$SERVICE" "$(project_args)" \
    --region="$REGION" --format='value(status.url)')"
  [ -n "$url" ] || die "the Cloud Run service has no URL yet (run gcp first)"

  ensure_environment

  step "Repository variables (read by the image job, which has no environment)"
  gh variable set GCP_PROJECT_ID --repo "$repo" --body "$GCP_PROJECT_ID"
  gh variable set GCP_REGION --repo "$repo" --body "$REGION"
  gh variable set GCP_AR_REPOSITORY --repo "$repo" --body "$AR_REPOSITORY"
  gh variable set GCP_WIF_PROVIDER --repo "$repo" \
    --body "projects/$number/locations/global/workloadIdentityPools/$WIF_POOL/providers/$WIF_PROVIDER"

  step "Environment variables"
  gh variable set CLOUD_RUN_SERVICE --repo "$repo" --env "$ENVIRONMENT" --body "$SERVICE"
  gh variable set STAGING_URL --repo "$repo" --env "$ENVIRONMENT" --body "$url"
  gh variable set TRUST_PROXY_HOPS --repo "$repo" --env "$ENVIRONMENT" --body "$TRUST_PROXY_HOPS"
  local existing
  existing="$(gh variable get EXPORT_CREDENTIAL_SHA256 --repo "$repo" \
    --env "$ENVIRONMENT" 2>/dev/null || true)"
  if [ "${ROTATE_EXPORT_CREDENTIAL:-0}" = "1" ]; then
    die "rotate the export credential with tooling/site-release/provision.sh github (story 9.15)"
  fi
  if [ -z "$existing" ]; then
    # A first digest only, so the API can start; the credential is discarded
    # and tooling/site-release/provision.sh github rotates it for deploy-site.
    local credential digest
    credential="$(openssl rand -hex 32)"
    digest="$(printf '%s' "$credential" | shasum -a 256 | cut -d' ' -f1)"
    unset credential
    gh variable set EXPORT_CREDENTIAL_SHA256 --repo "$repo" --env "$ENVIRONMENT" --body "$digest"
  fi
  echo "== Done."
}

case "${1:-}" in
gcp) provision_gcp ;;
neon) provision_neon ;;
probe) provision_probe ;;
github) provision_github ;;
*)
  echo "usage: $0 gcp | neon | probe | github" >&2
  exit 2
  ;;
esac
