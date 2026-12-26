#!/usr/bin/env bash
# Provisioning of one environment, staging or production (stories 4.1 and
# 19.1; AD-20, AD-22, AD-23; docs/operations.md "Provisioning"). Reviewed,
# idempotent commands, run by a person with authenticated `gcloud` and `gh`
# sessions once the Google Cloud project (with billing), the Neon project and
# the GitHub repository exist. CI never runs this file. It stays in this
# folder because applied migrations name its path.
#
# PROVISION_ENVIRONMENT, `staging` or `production`, is required and has no
# default. Every resource name below ends in it (`<env>`), and a run stops
# when GCP_PROJECT_ID is the other environment's project.
#
#   provision.sh gcp           APIs, Artifact Registry (staging: with a cleanup
#                              policy; production's images are all kept),
#                              service accounts, Workload Identity Federation,
#                              the runtime secret, the Cloud Run service,
#                              invoker, budget. Production: takes the Editor
#                              role from Google's default compute account
#   provision.sh neon          roles and database (neon-roles.sql), then stores
#                              the runtime URL and, in the GitHub environment
#                              `<env>` (created if missing), the migration URL
#   provision.sh probe         deploys a throwaway service, prints how Cloud Run
#                              forwards X-Forwarded-For, -Host and -Proto, then
#                              deletes it
#   provision.sh github        the GitHub environment `<env>` (main only;
#                              production: with the Owner as required reviewer)
#                              and its variables
#   provision.sh gcp-variables only the environment's own GCP_* variables, which
#                              override the repository's
#   provision.sh share-registry
#                              production: lets staging read production's API
#                              images while both exist (its pull and deploy
#                              accounts and its Cloud Run service agent)
#   provision.sh image-registry
#                              points the repository's GCP_* variables, which
#                              only the image job uses, at this environment's
#                              registry: the switch to production's, and with
#                              PROVISION_ENVIRONMENT=staging the way back
#   provision.sh auth          the auth secret (story 7.1): Secret Manager
#                              `<env>-auth-secret`, generated once, readable by
#                              the runtime account
#   provision.sh publish       the API's publication secrets (story 9.12): Secret
#                              Manager `<env>-github-dispatch-token` (the
#                              fine-grained PAT, entered at a hidden prompt) and
#                              the Access pair's `<env>-site-access-client-id` and
#                              `-secret` (their values come from
#                              tooling/site-release/provision.sh cloudflare), each
#                              readable by the runtime account only
#   provision.sh media         the private media bucket (story 15.1): the storage
#                              API, the bucket (uniform access, public access
#                              prevention, 7-day soft delete), the runtime
#                              account's role on it (create, get and delete
#                              objects, nothing else), and MEDIA_BUCKET
#   provision.sh admin-role    the admin CLI's role portfolio_admin
#                              (neon-admin-role.sql) and its URL in Secret Manager
#                              `<env>-admin-database-url`, readable by the Owner
#                              only (story 7.1)
#   provision.sh deploy-access limits CI's deploy account to the API's service
#                              (story 11.7): grants Cloud Run Developer there,
#                              then removes the project-wide grant of story 4.1.
#                              `gcp` does the same; this step does nothing else
#   provision.sh backup-role   the backup job's role portfolio_backup
#                              (neon-backup-role.sql), its service account and its
#                              password in Secret Manager
#                              `<env>-backup-database-password`, readable by that
#                              account only (story 11.7)
#   provision.sh backup        the backup job (story 11.7): its image in a
#                              registry repository of its own, read access to the
#                              media bucket, the R2 token and the monitor's address
#                              (hidden prompts), the Cloud Run job, its schedule,
#                              and 90 days of its log
#   provision.sh uptime        production: checks the public site every 5 minutes
#                              and e-mails ALERT_EMAIL when it fails (story 19.1).
#                              It never calls the API
#   provision.sh ruleset       the repository's rules for `main` (story 19.1): a
#                              pull request without required approvals, the checks
#                              that run on every pull request, no force push, no
#                              deletion, nobody on the bypass list
#
# Order: gcp, neon, probe, github, then auth and admin-role (both before the
# first pipeline run that migrates 0007_owner_auth.sql, whose grants name
# portfolio_admin, and deploys an API that requires BETTER_AUTH_SECRET). Each
# step can be re-run; `neon` rotates both database passwords and `github`
# keeps an existing export digest. `auth` and `admin-role` are targeted: they
# never touch the other roles' credentials, `auth` adds no version when one
# exists, and `admin-role` sets the role's password only when it creates the
# role (or with ROTATE_ADMIN_PASSWORD=1). The export credential is rotated by
# tooling/site-release/provision.sh github (story 9.15), which also stores it
# for deploy-site. `publish` runs before the first pipeline run that deploys
# an API requiring GITHUB_DISPATCH_TOKEN (story 9.12), and before
# tooling/site-release/provision.sh cloudflare stores the Access pair; it
# adds a token version only when there is none or with
# ROTATE_GITHUB_DISPATCH_TOKEN=1 (rotation, docs/operations.md "Secret
# inventory and rotation").
# `backup-role` runs before the first pipeline run that migrates
# 0014_backup_role.sql, whose grants name the role, and before a dump is
# restored. `backup` runs after `media` and `backup-role`, with the Owner's
# public key in tooling/backup/recipient.txt (staging's: recipient.staging.txt,
# until story 19.4) and the R2 bucket, its rules and its token made by hand
# (docs/operations.md, "Setting up backups"). Both keep existing secrets. `backup` refuses to start while a CI account or the API
# holds a project-wide role: Cloud Run Developer on the project could run the
# job with changed settings and so read its secrets. `deploy-access` comes
# first, and one deployment has to pass after it.
# `media` runs before the first pipeline run that deploys an API requiring
# MEDIA_BUCKET (story 15.1); it deletes nothing and can be re-run.
# `image-registry` comes last: docs/operations.md, "Switching the image
# registry". Nothing here turns production on: the Owner sets the repository
# variable PRODUCTION_ENABLED by hand.
#
# Environment:
#   PROVISION_ENVIRONMENT  all steps: staging or production, no default
#   GCP_PROJECT_ID       all steps but ruleset
#   GITHUB_REPOSITORY    owner/repo; gcp, neon, github, gcp-variables,
#                        share-registry, image-registry, media, ruleset
#   MEDIA_BUCKET         media: the bucket's name, unique in all of Google
#                        Cloud, default <GCP_PROJECT_ID>-media-<env>
#   BACKUP_R2_ENDPOINT   backup: https://<account id>.eu.r2.cloudflarestorage.com
#                        for a bucket in the EU jurisdiction (staging), without
#                        `.eu` for the default one; the other answers 403
#   BACKUP_R2_BUCKET     backup: the bucket's name, default
#                        portfolio-backup-<env>
#   NEON_DIRECT_HOST     neon, admin-role, backup-role, backup: the direct
#                        (non-pooled) endpoint host,
#                        ep-<id>.eu-central-1.aws.neon.tech
#   NEON_OWNER_ROLE      neon: the project's owner role, default neondb_owner
#   NEON_OWNER_DATABASE  neon: the database it connects to, default neondb
#   CA_BUNDLE            neon: CA certificates for psql's verify-full, default
#                        /etc/ssl/cert.pem (macOS) or
#                        /etc/ssl/certs/ca-certificates.crt (Debian, Ubuntu)
#   TRUST_PROXY_HOPS     github: the hop count the probe measured
#   BUDGET_AMOUNT        gcp: monthly budget in the billing account's
#                        currency, default 5
#   OWNER_PRINCIPAL      auth, admin-role: the IAM member that may read the
#                        auth secret and the admin URL to run the admin CLI,
#                        default `user:` + the active gcloud account
#   SITE_DOMAIN          uptime: the public site's domain, without https://
#   ALERT_EMAIL          uptime: who gets the e-mail
#   ROTATE_ADMIN_PASSWORD  admin-role: 1 sets a new portfolio_admin password
#                        and stores a new URL version (rotation)
#   ROTATE_BACKUP_PASSWORD  backup-role: 1 sets a new portfolio_backup password
#                        and stores it
#   ROTATE_BACKUP_R2_TOKEN, ROTATE_BACKUP_PING_URL  backup: 1 asks for a new
#                        value and stores it
#   ROTATE_GITHUB_DISPATCH_TOKEN  publish: 1 stores a new PAT version
#                        (rotation, before the old token expires)
#
# Secrets are never printed, passed as arguments or written to files: they
# are read with `read -rs` or generated into variables and piped to the
# command that stores them, or handed to a container as environment
# variables (psql reads PGPASSWORD; no connection string carries one).
set -euo pipefail

ENVIRONMENT="${PROVISION_ENVIRONMENT:-}"
case "$ENVIRONMENT" in
staging) OTHER="production" PREFIX="STAGING" ;;
production) OTHER="staging" PREFIX="PRODUCTION" ;;
*)
  echo "provision: PROVISION_ENVIRONMENT must be staging or production; it has no default" >&2
  exit 2
  ;;
esac

REGION="europe-west3"
AR_REPOSITORY="portfolio"
SERVICE="portfolio-api-$ENVIRONMENT"
RUNTIME_ACCOUNT="api-$ENVIRONMENT"
SECRET="$ENVIRONMENT-database-url"
AUTH_SECRET="$ENVIRONMENT-auth-secret"
ADMIN_URL_SECRET="$ENVIRONMENT-admin-database-url"
DISPATCH_TOKEN_SECRET="$ENVIRONMENT-github-dispatch-token"
ACCESS_ID_SECRET="$ENVIRONMENT-site-access-client-id"
ACCESS_SECRET_SECRET="$ENVIRONMENT-site-access-client-secret"
# The checks that run on every pull request, by job name (ci.yml), which `main`
# requires. tooling/staging/provision.test.mjs compares them with the workflow.
REQUIRED_CHECKS=(
  "Change scope"
  "Checks"
  "Integration (PostgreSQL 18)"
  "Secret scan"
  "Dependency audit and public bundle"
  "Tokens"
)
# The runtime account's custom role on the media bucket (story 15.1).
MEDIA_ROLE="portfolioMediaObjects"
# The backup job (story 11.7). Its images are in a repository of their own: CI
# cannot write there, and no clean-up policy deletes the one the job uses.
BACKUP_JOB="portfolio-backup-$ENVIRONMENT"
BACKUP_REPOSITORY="portfolio-backup"
BACKUP_ACCOUNT="backup-$ENVIRONMENT"
BACKUP_STARTER="backup-start-$ENVIRONMENT"
BACKUP_PASSWORD_SECRET="$ENVIRONMENT-backup-database-password"
BACKUP_R2_ID_SECRET="$ENVIRONMENT-backup-r2-access-key-id"
BACKUP_R2_KEY_SECRET="$ENVIRONMENT-backup-r2-secret-access-key"
BACKUP_PING_SECRET="$ENVIRONMENT-backup-ping-url"
# Every 12 hours, UTC.
BACKUP_SCHEDULE="17 2,14 * * *"
# As long as the dumps, so each marker can be compared with the job's log.
BACKUP_LOG_DAYS=90
WIF_POOL="github"
WIF_PROVIDER="github-actions"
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

# Stops when GCP_PROJECT_ID is the other environment's project, so a value left
# in the shell cannot mix the two.
check_project() {
  need GCP_PROJECT_ID
  ! gcloud iam service-accounts describe "$(sa_email "api-$OTHER")" \
    "$(project_args)" >/dev/null 2>&1 ||
    die "$GCP_PROJECT_ID is $OTHER's project (it has the account api-$OTHER), not $ENVIRONMENT's"
}

# The GitHub environment, deployable from main only, so no other branch's
# workflow can read its secret. Production's also waits for the Owner, the
# signed-in `gh` user, who may approve their own run. Used by `neon` (before
# it stores the migration URL there) and `github`.
ensure_environment() {
  local repo="$GITHUB_REPOSITORY" policies reviewer="" reviewers bypass
  local path="repos/$GITHUB_REPOSITORY/environments/$ENVIRONMENT"
  local rule='[.protection_rules[]? | select(.type == "required_reviewers") | .reviewers[]? | "\(.type) \(.reviewer.id)"] | join(",")'
  step "Environment $ENVIRONMENT, deployable from main only"
  if [ "$ENVIRONMENT" = production ]; then
    reviewer="$(gh api user --jq .id)"
    [[ "$reviewer" =~ ^[0-9]+$ ]] || die "gh names no signed-in user"
  fi
  # GitHub does not document what a request without a reviewer does to an
  # existing one, so every request carries the whole rule.
  jq -n --arg reviewer "$reviewer" '{
    deployment_branch_policy: {protected_branches: false, custom_branch_policies: true}
  } + if $reviewer == "" then {} else {
    prevent_self_review: false,
    reviewers: [{type: "User", id: ($reviewer | tonumber)}]
  } end' | gh api -X PUT "$path" --input - >/dev/null
  policies="$(gh api "$path/deployment-branch-policies" \
    --jq '.branch_policies[].name')"
  if ! grep -qx main <<<"$policies"; then
    gh api -X POST "repos/$repo/environments/$ENVIRONMENT/deployment-branch-policies" \
      -f name=main -f type=branch >/dev/null
  fi
  [ "$ENVIRONMENT" = production ] || return 0
  reviewers="$(gh api "$path" --jq "$rule")"
  [ "$reviewers" = "User $reviewer" ] ||
    die "the production environment does not wait for the Owner alone; its reviewers are: ${reviewers:-none}"
  policies="$(gh api "$path/deployment-branch-policies" \
    --jq '.branch_policies[].name')"
  [ "$policies" = main ] ||
    die "the production environment can be deployed from more than main: $policies"
  echo "== It waits for the Owner's approval, and deploys from main only."
  bypass="$(gh api "$path" --jq 'if has("can_admins_bypass") then .can_admins_bypass else "unknown" end')"
  [ "$bypass" = false ] ||
    echo "== By hand, on GitHub: Settings, Environments, production: turn off \"Allow administrators to bypass configured protection rules\" (now: $bypass)."
}

# A resource's own IAM policy, one `role<TAB>member` per line.
# policy_of <gcloud words of a get-iam-policy command>...
policy_of() {
  gcloud "$@" "$(project_args)" --flatten='bindings[].members' \
    --format='value(bindings.role,bindings.members)'
}

# The project-wide roles of the CI accounts and the API's runtime account.
# There must be none: each reaches named resources only.
project_wide_roles() {
  # `gcloud projects` takes the project as its argument.
  gcloud projects get-iam-policy "$GCP_PROJECT_ID" --flatten='bindings[].members' \
    --format='value(bindings.role,bindings.members)' |
    { grep -E "serviceAccount:(gha-[a-z-]+|$RUNTIME_ACCOUNT)@" || true; }
}

# Stops unless gha-deploy can deploy the API's service, and neither it nor
# another CI account nor the API holds anything on the whole project.
check_deploy_access() {
  local wide policy
  wide="$(project_wide_roles)"
  [ -z "$wide" ] || die "these accounts hold project-wide roles, so they could reach the backup job; run \`$0 deploy-access\`, and remove by hand what it leaves:
$wide"
  policy="$(policy_of run services get-iam-policy "$SERVICE" --region="$REGION")"
  grep -qxF "roles/run.developer"$'\t'"serviceAccount:$(sa_email gha-deploy)" <<<"$policy" ||
    die "gha-deploy cannot deploy $SERVICE; run \`$0 deploy-access\`"
}

# Cloud Run Developer for gha-deploy on the API's service, where Google's
# documentation asks for it, and not on the project (story 11.7). Granted
# before the project-wide one goes, so there is no moment without either.
limit_deploy_access() {
  local member wide
  member="serviceAccount:$(sa_email gha-deploy)"
  step "gha-deploy: Cloud Run Developer on $SERVICE only"
  gcloud run services add-iam-policy-binding "$SERVICE" "$(project_args)" \
    --region="$REGION" --member="$member" --role=roles/run.developer \
    --condition=None >/dev/null
  wide="$(project_wide_roles)"
  if grep -qxF "roles/run.developer"$'\t'"$member" <<<"$wide"; then
    gcloud projects remove-iam-policy-binding "$GCP_PROJECT_ID" \
      --member="$member" --role=roles/run.developer --condition=None >/dev/null
    echo "== Removed gha-deploy's project-wide roles/run.developer."
  fi
  check_deploy_access
}

provision_deploy_access() {
  need GCP_PROJECT_ID
  limit_deploy_access
  cat <<EOF
== Done. A change of permissions needs 2 to 7 minutes, sometimes longer. Then
let a \`main\` run deploy $ENVIRONMENT, before \`$0 backup\`. If its
deploy job fails: docs/operations.md, "CI's deploy permission".
EOF
}

# Stops when a resource's own policy names anyone but the one member.
# only_member <what> <member, or nothing for nobody> <gcloud words>...
only_member() {
  local what="$1" allowed="$2" policy others
  shift 2
  policy="$(policy_of "$@")"
  others="$(cut -f2 <<<"$policy" | grep . | grep -vxF -- "${allowed:-nobody}" || true)"
  [ -z "$others" ] || die "$what is also open to these members; remove them first:
$others"
}

# Google's default compute account, when it holds Editor on the project:
# Editors reach every new bucket, the media included.
default_editor() {
  gcloud projects get-iam-policy "$GCP_PROJECT_ID" --flatten='bindings[].members' \
    --format='value(bindings.role,bindings.members)' |
    { grep -E '^roles/editor.serviceAccount:[0-9]+-compute@developer\.gserviceaccount\.com$' || true; }
}

# Production only: staging keeps what it has until it is removed (19.4).
drop_default_editor() {
  [ "$ENVIRONMENT" = production ] || return 0
  local binding
  step "No Editor role for the default compute account"
  binding="$(default_editor)"
  if [ -n "$binding" ]; then
    gcloud projects remove-iam-policy-binding "$GCP_PROJECT_ID" \
      --member="${binding#*$'\t'}" --role=roles/editor --condition=None >/dev/null
    echo "== Removed: nothing here runs as that account."
  fi
  check_default_editor
}

check_default_editor() {
  [ "$ENVIRONMENT" = production ] || return 0
  [ -z "$(default_editor)" ] ||
    die "the default compute account is Editor of $GCP_PROJECT_ID; run \`$0 gcp\`"
}

# Production's running image and the earlier releases must stay in the
# registry: a restart after a rotation, a restore and a rollback need them.
check_no_cleanup() {
  local policies
  policies="$(gcloud artifacts repositories describe "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" --format='value(cleanupPolicies)')"
  [ -z "$policies" ] ||
    die "production's registry has a clean-up policy, which can delete the image that is running; remove it: gcloud artifacts repositories delete-cleanup-policies $AR_REPOSITORY --policynames=<names> --location=$REGION --project=$GCP_PROJECT_ID"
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
  drop_default_editor

  step "Artifact Registry repository $AR_REPOSITORY (immutable tags)"
  if ! gcloud artifacts repositories describe "$AR_REPOSITORY" \
    "$(project_args)" --location="$REGION" >/dev/null 2>&1; then
    gcloud artifacts repositories create "$AR_REPOSITORY" "$(project_args)" \
      --location="$REGION" --repository-format=docker --immutable-tags \
      --description="Portfolio API images ($ENVIRONMENT)"
  fi
  # Staging always runs its newest image, so old ones can go. Production runs
  # the last approved one while every `main` run adds another: no count or age
  # tells which images it needs, so nothing there is deleted automatically.
  if [ "$ENVIRONMENT" = production ]; then
    check_no_cleanup
  else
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
  fi

  step "Service accounts"
  ensure_service_account gha-image-push "CI: push API images"
  ensure_service_account gha-image-pull "CI: pull API images for migrations"
  ensure_service_account gha-deploy "CI: deploy the $ENVIRONMENT API"
  ensure_service_account "$RUNTIME_ACCOUNT" "Runtime: $ENVIRONMENT API"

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

  step "gha-deploy may act as the runtime account only"
  gcloud iam service-accounts add-iam-policy-binding "$(sa_email "$RUNTIME_ACCOUNT")" \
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
  # The image job (no environment) may push; only jobs in this
  # environment may pull for migrations or deploy.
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
    --member="serviceAccount:$(sa_email "$RUNTIME_ACCOUNT")" \
    --role=roles/secretmanager.secretAccessor --condition=None >/dev/null

  step "Cloud Run service $SERVICE (placeholder image until the first deploy)"
  if ! gcloud run services describe "$SERVICE" "$(project_args)" \
    --region="$REGION" >/dev/null 2>&1; then
    gcloud run deploy "$SERVICE" "$(project_args)" --region="$REGION" \
      --image="$HELLO_IMAGE" --service-account="$(sa_email "$RUNTIME_ACCOUNT")" \
      --cpu=1 --memory=1Gi --min-instances=0 --max-instances=1 \
      --concurrency=80 --timeout=120 --cpu-throttling \
      --no-allow-unauthenticated --quiet
  fi
  # The public origin of the static CMS: AD-15's policies, not IAM, guard it.
  gcloud run services add-iam-policy-binding "$SERVICE" "$(project_args)" \
    --region="$REGION" --member=allUsers --role=roles/run.invoker \
    --condition=None >/dev/null
  limit_deploy_access

  step "Budget alert (alerts are not a cap)"
  local billing
  billing="$(gcloud billing projects describe "$GCP_PROJECT_ID" \
    --format='value(billingAccountName)')"
  billing="${billing#billingAccounts/}"
  [ -n "$billing" ] || die "the project has no billing account"
  if [ -z "$(gcloud billing budgets list --billing-account="$billing" \
    --filter="displayName=portfolio-$ENVIRONMENT" --format='value(name)')" ]; then
    gcloud billing budgets create --billing-account="$billing" \
      --display-name="portfolio-$ENVIRONMENT" \
      --budget-amount="${BUDGET_AMOUNT:-5}" \
      --filter-projects="projects/$GCP_PROJECT_ID" \
      --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 \
      --threshold-rule=percent=1.0 \
      --threshold-rule=percent=1.0,basis=forecasted-spend
  fi

  cat <<EOF
== Done. One manual step left: set the Cloud Run spend cap to \$5 for this
project in the Google Cloud console (gcloud has no flag for it). It does not
fully cover egress without Direct VPC egress (docs/operations.md, "Cost").
EOF
}

check_neon_host() {
  case "$NEON_DIRECT_HOST" in
  ep-*.neon.tech) ;;
  *) die "NEON_DIRECT_HOST must be the direct endpoint host (ep-….neon.tech)" ;;
  esac
  case "$NEON_DIRECT_HOST" in
  *-pooler.*) die "NEON_DIRECT_HOST must be the direct host, not the pooler" ;;
  esac
}

# Sets and exports the psql connection variables for the Neon owner role
# (the password read without echo) and NEON_CA_BUNDLE, the host's CA bundle
# the postgres image mounts (it has no CA store of its own).
neon_owner_connection() {
  PGHOST="$NEON_DIRECT_HOST"
  PGUSER="${NEON_OWNER_ROLE:-neondb_owner}"
  PGDATABASE="${NEON_OWNER_DATABASE:-neondb}"
  PGSSLMODE="verify-full"
  local bundle="${CA_BUNDLE:-}"
  if [ -z "$bundle" ]; then
    for bundle in /etc/ssl/cert.pem /etc/ssl/certs/ca-certificates.crt; do
      [ -f "$bundle" ] && break
    done
  fi
  [ -f "$bundle" ] || die "no CA bundle found; set CA_BUNDLE"
  NEON_CA_BUNDLE="$bundle"
  echo "Password of the Neon role $PGUSER (not echoed):"
  read -rs PGPASSWORD
  [ -n "$PGPASSWORD" ] || die "no password given"
  export PGHOST PGUSER PGDATABASE PGSSLMODE PGPASSWORD
}

# The IAM member that runs the admin CLI (OWNER_PRINCIPAL, else the active
# gcloud account).
owner_principal() {
  if [ -n "${OWNER_PRINCIPAL:-}" ]; then
    echo "$OWNER_PRINCIPAL"
    return
  fi
  local account
  account="$(gcloud config get-value account 2>/dev/null)"
  [ -n "$account" ] || die "no active gcloud account; set OWNER_PRINCIPAL"
  echo "user:$account"
}

# Creates a Secret Manager secret in the region when missing.
ensure_secret() {
  local name="$1"
  if ! gcloud secrets describe "$name" "$(project_args)" >/dev/null 2>&1; then
    gcloud secrets create "$name" "$(project_args)" \
      --replication-policy=user-managed --locations="$REGION"
  fi
}

# Whether the secret has an enabled version.
has_enabled_version() {
  [ -n "$(gcloud secrets versions list "$1" "$(project_args)" \
    --filter='state=ENABLED' --limit=1 --format='value(name)')" ]
}

provision_neon() {
  need GCP_PROJECT_ID GITHUB_REPOSITORY NEON_DIRECT_HOST
  check_neon_host
  local pooled_host="${NEON_DIRECT_HOST/./-pooler.}"

  # Before any password changes: the migration URL is stored there below.
  ensure_environment

  local PGHOST PGUSER PGDATABASE PGSSLMODE PGPASSWORD NEON_CA_BUNDLE
  neon_owner_connection
  local bundle="$NEON_CA_BUNDLE"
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
    gh secret set "${PREFIX}_MIGRATION_DATABASE_URL" --repo "$GITHUB_REPOSITORY" \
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
    --service-account="$(sa_email "$RUNTIME_ACCOUNT")" \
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
record the output and decide from it (docs/operations.md, "Proxy trust"). Record
`xfh` and `xfp` from the third line too: with TRUST_PROXY_HOPS > 0 Fastify
takes request.host and request.protocol from them.
EOF
}

# The four variables that name a project's registry and CI's way into it.
# set_gcp_variables [--env <name>]: an environment's, or the repository's
set_gcp_variables() {
  local number repo="$GITHUB_REPOSITORY"
  number="$(gcloud projects describe "$GCP_PROJECT_ID" --format='value(projectNumber)')"
  [ -n "$number" ] || die "$GCP_PROJECT_ID has no project number"
  gh variable set GCP_PROJECT_ID --repo "$repo" "$@" --body "$GCP_PROJECT_ID"
  gh variable set GCP_REGION --repo "$repo" "$@" --body "$REGION"
  gh variable set GCP_AR_REPOSITORY --repo "$repo" "$@" --body "$AR_REPOSITORY"
  gh variable set GCP_WIF_PROVIDER --repo "$repo" "$@" \
    --body "projects/$number/locations/global/workloadIdentityPools/$WIF_POOL/providers/$WIF_PROVIDER"
}

provision_gcp_variables() {
  need GITHUB_REPOSITORY
  step "The environment $ENVIRONMENT's own GCP_* variables"
  set_gcp_variables --env "$ENVIRONMENT"
  echo "== Done. Its jobs no longer follow the repository's variables."
}

# Staging's project, as staging's own variables name it; empty once staging's
# GitHub environment is gone (19.4).
staging_project() {
  local project names
  # Listed, not asked for: no answer must never pass for "gone".
  names="$(gh api "repos/$GITHUB_REPOSITORY/environments?per_page=100" --jq '.environments[].name')" ||
    die "GitHub did not list the environments"
  grep -qx staging <<<"$names" || return 0
  project="$(gh variable get GCP_PROJECT_ID --repo "$GITHUB_REPOSITORY" --env staging 2>/dev/null || true)"
  [ -n "$project" ] ||
    die "staging has no GCP_* variables of its own; run \`PROVISION_ENVIRONMENT=staging $0 gcp-variables\` with staging's project first"
  [ "$project" != "$GCP_PROJECT_ID" ] || die "staging's variables name $GCP_PROJECT_ID, production's project"
  echo "$project"
}

# Who in staging reads production's images: CI's migrate and deploy accounts,
# and the agent with which Cloud Run pulls an image.
registry_readers() {
  local number
  number="$(gcloud projects describe "$1" --format='value(projectNumber)')"
  [ -n "$number" ] || die "$1 has no project number"
  echo "serviceAccount:gha-image-pull@$1.iam.gserviceaccount.com"
  echo "serviceAccount:gha-deploy@$1.iam.gserviceaccount.com"
  echo "serviceAccount:service-$number@serverless-robot-prod.iam.gserviceaccount.com"
}

# Stops unless each of them holds the reader role, and no other.
check_registry_readers() {
  local readers member roles
  readers="$(registry_readers "$1")"
  while read -r member; do
    roles="$(policy_of artifacts repositories get-iam-policy "$AR_REPOSITORY" --location="$REGION" |
      { grep -F -- "$member" || true; } | cut -f1 | sort -u)"
    [ "$roles" = roles/artifactregistry.reader ] ||
      die "$member holds ${roles:-no role} on production's registry, not Reader alone; run \`$0 share-registry\`"
  done <<<"$readers"
}

provision_share_registry() {
  need GITHUB_REPOSITORY
  [ "$ENVIRONMENT" = production ] || die "only production's registry is shared"
  local staging readers member
  staging="$(staging_project)"
  [ -n "$staging" ] || die "there is no staging environment to share with"
  readers="$(registry_readers "$staging")"
  step "Staging ($staging) may read the images in $AR_REPOSITORY"
  while read -r member; do
    gcloud artifacts repositories add-iam-policy-binding "$AR_REPOSITORY" \
      "$(project_args)" --location="$REGION" --member="$member" \
      --role=roles/artifactregistry.reader --condition=None >/dev/null </dev/null
  done <<<"$readers"
  check_registry_readers "$staging"
  echo "== Done, and read back. Wait 10 minutes before \`$0 image-registry\`: Google needs that long."
}

provision_image_registry() {
  need GITHUB_REPOSITORY
  local staging
  gcloud artifacts repositories describe "$AR_REPOSITORY" "$(project_args)" \
    --location="$REGION" >/dev/null 2>&1 || die "$GCP_PROJECT_ID has no registry; run \`$0 gcp\` first"
  gcloud iam service-accounts describe "$(sa_email gha-image-push)" "$(project_args)" \
    >/dev/null 2>&1 || die "$GCP_PROJECT_ID has no push account; run \`$0 gcp\` first"
  if [ "$ENVIRONMENT" = production ]; then
    check_no_cleanup
    # Staging keeps working only with variables of its own and read access.
    staging="$(staging_project)"
    [ -z "$staging" ] || check_registry_readers "$staging"
  fi
  step "Repository variables: the image job pushes to $ENVIRONMENT's registry"
  set_gcp_variables
  echo "== Done, from the next \`main\` run on. To go back, run this step for the other environment."
}

provision_github() {
  need GCP_PROJECT_ID GITHUB_REPOSITORY TRUST_PROXY_HOPS
  [[ "$TRUST_PROXY_HOPS" =~ ^[0-9]$ ]] || die "TRUST_PROXY_HOPS must be 0-9"
  local url repo="$GITHUB_REPOSITORY"
  url="$(gcloud run services describe "$SERVICE" "$(project_args)" \
    --region="$REGION" --format='value(status.url)')"
  [ -n "$url" ] || die "the Cloud Run service has no URL yet (run gcp first)"

  ensure_environment

  step "Environment variables"
  set_gcp_variables --env "$ENVIRONMENT"
  gh variable set CLOUD_RUN_SERVICE --repo "$repo" --env "$ENVIRONMENT" --body "$SERVICE"
  gh variable set "${PREFIX}_URL" --repo "$repo" --env "$ENVIRONMENT" --body "$url"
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
  if ! gh variable get GCP_PROJECT_ID --repo "$repo" >/dev/null 2>&1; then
    echo "== The repository names no registry yet: run \`$0 image-registry\`, or the image job cannot push."
  fi
  echo "== Done."
}

provision_auth() {
  need GCP_PROJECT_ID
  local owner
  owner="$(owner_principal)"

  step "Secret $AUTH_SECRET (the API's BETTER_AUTH_SECRET)"
  ensure_secret "$AUTH_SECRET"
  gcloud secrets add-iam-policy-binding "$AUTH_SECRET" "$(project_args)" \
    --member="serviceAccount:$(sa_email "$RUNTIME_ACCOUNT")" \
    --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
  # The admin CLI runs with the same secret, from the Owner's machine.
  gcloud secrets add-iam-policy-binding "$AUTH_SECRET" "$(project_args)" \
    --member="$owner" \
    --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
  if has_enabled_version "$AUTH_SECRET"; then
    echo "== $AUTH_SECRET already has a version; it is kept (rotation: docs/operations.md, \"The auth secret\")."
  else
    # 32 random bytes, base64: generated into the pipe, never a variable,
    # an argument or a file.
    openssl rand -base64 32 | tr -d '\n' |
      gcloud secrets versions add "$AUTH_SECRET" "$(project_args)" --data-file=-
  fi
  echo "== Done."
}

provision_publish() {
  need GCP_PROJECT_ID
  local name
  for name in "$DISPATCH_TOKEN_SECRET" "$ACCESS_ID_SECRET" "$ACCESS_SECRET_SECRET"; do
    step "Secret $name (readable by $RUNTIME_ACCOUNT only)"
    ensure_secret "$name"
    gcloud secrets add-iam-policy-binding "$name" "$(project_args)" \
      --member="serviceAccount:$(sa_email "$RUNTIME_ACCOUNT")" \
      --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
  done
  if has_enabled_version "$DISPATCH_TOKEN_SECRET" && [ "${ROTATE_GITHUB_DISPATCH_TOKEN:-0}" != "1" ]; then
    echo "== $DISPATCH_TOKEN_SECRET already has a version; it is kept (rotation: ROTATE_GITHUB_DISPATCH_TOKEN=1)."
  else
    [ -t 0 ] || die "the dispatch token is read from a terminal only"
    local token
    # The fine-grained PAT (docs/operations.md, "The GitHub dispatch token"): never echoed, an
    # argument or a file; piped to Secret Manager and unset.
    read -rs -p "GitHub dispatch token (fine-grained, this repository, Actions: read and write): " token
    echo
    [[ "$token" =~ ^github_pat_[A-Za-z0-9_]{20,240}$ ]] || {
      unset token
      die "that is not a fine-grained personal access token"
    }
    printf '%s' "$token" |
      gcloud secrets versions add "$DISPATCH_TOKEN_SECRET" "$(project_args)" --data-file=-
    unset token
  fi
  has_enabled_version "$ACCESS_ID_SECRET" && has_enabled_version "$ACCESS_SECRET_SECRET" ||
    echo "== The Access pair has no version yet: run tooling/site-release/provision.sh cloudflare next."
  echo "== Done. The API reads the new values from its next deploy (a main run)."
}

provision_media() {
  need GCP_PROJECT_ID GITHUB_REPOSITORY
  check_default_editor
  local bucket="${MEDIA_BUCKET:-$GCP_PROJECT_ID-media-$ENVIRONMENT}"
  [[ "$bucket" =~ ^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$ ]] ||
    die "MEDIA_BUCKET must be 3-63 lowercase letters, digits, '-' or '_'"

  step "Cloud Storage API"
  gcloud services enable storage.googleapis.com "$(project_args)"

  step "Bucket gs://$bucket in $REGION (private, 7-day soft delete)"
  # Listed in this project, not described: a bucket of that name in another
  # project is never touched, and creating it then fails here.
  local location
  location="$(gcloud storage buckets list "$(project_args)" \
    --filter="name=$bucket" --format='value(location)')"
  if [ -z "$location" ]; then
    gcloud storage buckets create "gs://$bucket" "$(project_args)" \
      --location="$REGION" --default-storage-class=STANDARD \
      --uniform-bucket-level-access --public-access-prevention \
      --soft-delete-duration=7d
  else
    [ "$(tr '[:upper:]' '[:lower:]' <<<"$location")" = "$REGION" ] ||
      die "gs://$bucket is in $location, not $REGION"
    gcloud storage buckets update "gs://$bucket" "$(project_args)" \
      --uniform-bucket-level-access --public-access-prevention \
      --soft-delete-duration=7d
  fi

  step "Role $MEDIA_ROLE (create, get and delete objects; no list)"
  local permissions="storage.objects.create,storage.objects.get,storage.objects.delete"
  if ! gcloud iam roles describe "$MEDIA_ROLE" "$(project_args)" >/dev/null 2>&1; then
    gcloud iam roles create "$MEDIA_ROLE" "$(project_args)" \
      --title="Portfolio media objects" --stage=GA \
      --permissions="$permissions" >/dev/null
  else
    gcloud iam roles update "$MEDIA_ROLE" "$(project_args)" \
      --permissions="$permissions" >/dev/null
  fi
  # On this bucket only, never on the project.
  gcloud storage buckets add-iam-policy-binding "gs://$bucket" "$(project_args)" \
    --member="serviceAccount:$(sa_email "$RUNTIME_ACCOUNT")" \
    --role="projects/$GCP_PROJECT_ID/roles/$MEDIA_ROLE" --condition=None >/dev/null

  step "Environment variable MEDIA_BUCKET"
  gh variable set MEDIA_BUCKET --repo "$GITHUB_REPOSITORY" \
    --env "$ENVIRONMENT" --body "$bucket"
  echo "== Done. The API uses the bucket from its next deploy (a main run)."
}

provision_admin_role() {
  need GCP_PROJECT_ID NEON_DIRECT_HOST
  check_neon_host
  local owner rotate=off
  owner="$(owner_principal)"
  [ "${ROTATE_ADMIN_PASSWORD:-0}" = "1" ] && rotate=on

  step "Secret $ADMIN_URL_SECRET (readable by $owner only)"
  ensure_secret "$ADMIN_URL_SECRET"
  gcloud secrets add-iam-policy-binding "$ADMIN_URL_SECRET" "$(project_args)" \
    --member="$owner" \
    --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
  # Refuse when a service account can read it.
  local policy
  policy="$(gcloud secrets get-iam-policy "$ADMIN_URL_SECRET" "$(project_args)" \
    --format=json)"
  if grep -q '"serviceAccount:' <<<"$policy"; then
    die "a service account can read $ADMIN_URL_SECRET; remove its binding"
  fi

  local PGHOST PGUSER PGDATABASE PGSSLMODE PGPASSWORD NEON_CA_BUNDLE
  neon_owner_connection
  PORTFOLIO_ADMIN_PASSWORD="$(openssl rand -hex 32)"
  PORTFOLIO_ADMIN_ROTATE="$rotate"
  export PORTFOLIO_ADMIN_PASSWORD PORTFOLIO_ADMIN_ROTATE

  step "Role portfolio_admin (neon-admin-role.sql, run by psql from $PSQL_IMAGE)"
  local outcome
  outcome="$(docker run --rm -i -v "$NEON_CA_BUNDLE:/tmp/ca.pem:ro" \
    -e PGSSLROOTCERT=/tmp/ca.pem \
    -e PGHOST -e PGUSER -e PGDATABASE -e PGSSLMODE -e PGPASSWORD \
    -e PORTFOLIO_ADMIN_PASSWORD -e PORTFOLIO_ADMIN_ROTATE \
    "$PSQL_IMAGE" psql -X -f - <"$HERE/neon-admin-role.sql")"
  unset PGPASSWORD
  echo "$outcome"
  case "$outcome" in
  *"portfolio_admin: created"* | *"portfolio_admin: password rotated"*)
    step "Admin URL (direct host, portfolio_admin) -> Secret Manager $ADMIN_URL_SECRET"
    printf 'postgresql://portfolio_admin:%s@%s/portfolio?sslmode=verify-full' \
      "$PORTFOLIO_ADMIN_PASSWORD" "$NEON_DIRECT_HOST" |
      gcloud secrets versions add "$ADMIN_URL_SECRET" "$(project_args)" --data-file=-
    ;;
  *"portfolio_admin: exists, password unchanged"*)
    has_enabled_version "$ADMIN_URL_SECRET" ||
      die "portfolio_admin exists but $ADMIN_URL_SECRET has no version; re-run with ROTATE_ADMIN_PASSWORD=1"
    ;;
  *) die "unexpected output from neon-admin-role.sql" ;;
  esac
  unset PORTFOLIO_ADMIN_PASSWORD PORTFOLIO_ADMIN_ROTATE
  echo "== Done."
}

# A secret only the backup job reads.
ensure_backup_secret() {
  ensure_secret "$1"
  gcloud secrets add-iam-policy-binding "$1" "$(project_args)" \
    --member="serviceAccount:$(sa_email "$BACKUP_ACCOUNT")" \
    --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
}

# Asks for a value without echo and stores it, unless the secret has one.
# store_hidden <secret> <1 to replace> <prompt> <pattern>
store_hidden() {
  local value
  if has_enabled_version "$1" && [ "$2" != 1 ]; then
    echo "== $1 already has a version; it is kept."
    return
  fi
  [ -t 0 ] || die "$1 is read from a terminal only"
  read -rs -p "$3: " value
  echo
  [[ "$value" =~ $4 ]] || {
    unset value
    die "that does not look like the value for $1"
  }
  printf '%s' "$value" |
    gcloud secrets versions add "$1" "$(project_args)" --data-file=-
  unset value
}

provision_backup_role() {
  need GCP_PROJECT_ID NEON_DIRECT_HOST
  check_neon_host
  local rotate=off
  [ "${ROTATE_BACKUP_PASSWORD:-0}" = "1" ] && rotate=on

  step "Service account $BACKUP_ACCOUNT, the only reader of $BACKUP_PASSWORD_SECRET"
  ensure_service_account "$BACKUP_ACCOUNT" "Runtime: $ENVIRONMENT backup job"
  ensure_backup_secret "$BACKUP_PASSWORD_SECRET"

  local PGHOST PGUSER PGDATABASE PGSSLMODE PGPASSWORD NEON_CA_BUNDLE
  neon_owner_connection
  PORTFOLIO_BACKUP_PASSWORD="$(openssl rand -hex 32)"
  PORTFOLIO_BACKUP_ROTATE="$rotate"
  export PORTFOLIO_BACKUP_PASSWORD PORTFOLIO_BACKUP_ROTATE

  step "Role portfolio_backup (neon-backup-role.sql, run by psql from $PSQL_IMAGE)"
  local outcome
  outcome="$(docker run --rm -i -v "$NEON_CA_BUNDLE:/tmp/ca.pem:ro" \
    -e PGSSLROOTCERT=/tmp/ca.pem \
    -e PGHOST -e PGUSER -e PGDATABASE -e PGSSLMODE -e PGPASSWORD \
    -e PORTFOLIO_BACKUP_PASSWORD -e PORTFOLIO_BACKUP_ROTATE \
    "$PSQL_IMAGE" psql -X -f - <"$HERE/neon-backup-role.sql")"
  unset PGPASSWORD
  echo "$outcome"
  case "$outcome" in
  *"portfolio_backup: created"* | *"portfolio_backup: password rotated"*)
    step "Password -> Secret Manager $BACKUP_PASSWORD_SECRET"
    printf '%s' "$PORTFOLIO_BACKUP_PASSWORD" |
      gcloud secrets versions add "$BACKUP_PASSWORD_SECRET" "$(project_args)" --data-file=-
    ;;
  *"portfolio_backup: exists, password unchanged"*)
    has_enabled_version "$BACKUP_PASSWORD_SECRET" ||
      die "portfolio_backup exists but $BACKUP_PASSWORD_SECRET has no version; re-run with ROTATE_BACKUP_PASSWORD=1"
    ;;
  *) die "unexpected output from neon-backup-role.sql" ;;
  esac
  unset PORTFOLIO_BACKUP_PASSWORD PORTFOLIO_BACKUP_ROTATE
  echo "== Done."
}

provision_backup() {
  need GCP_PROJECT_ID NEON_DIRECT_HOST BACKUP_R2_ENDPOINT
  check_neon_host
  step "CI and the API hold no project-wide role"
  check_deploy_access
  check_default_editor
  local folder="$HERE/../backup" account image tag registry digest name
  # Staging's own key, until story 19.4: its backups must stay readable with
  # the private key made for them, and never be written to production's.
  local recipient="recipient.txt" other="recipient.staging.txt" key
  [ "$ENVIRONMENT" != staging ] || recipient="recipient.staging.txt" other="recipient.txt"
  local r2_bucket="${BACKUP_R2_BUCKET:-portfolio-backup-$ENVIRONMENT}"
  local media_bucket="${MEDIA_BUCKET:-$GCP_PROJECT_ID-media-$ENVIRONMENT}"
  account="$(sa_email "$BACKUP_ACCOUNT")"
  [[ "$BACKUP_R2_ENDPOINT" =~ ^https://[0-9a-f]{32}(\.eu)?\.r2\.cloudflarestorage\.com$ ]] ||
    die "BACKUP_R2_ENDPOINT must be https://<account id>.eu.r2.cloudflarestorage.com, or without .eu"
  [[ "$r2_bucket" =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || die "BACKUP_R2_BUCKET is not a bucket name"
  key="$(grep -E '^age1[a-z0-9]{58}$' "$folder/$recipient" || true)"
  [[ "$key" =~ ^age1[a-z0-9]{58}$ ]] ||
    die "tooling/backup/$recipient must hold one public key (docs/operations.md, \"The backup key\")"
  ! grep -qsxF -- "$key" "$folder/$other" ||
    die "tooling/backup/$recipient and $other hold the same key; each environment needs its own"
  gcloud secrets describe "$BACKUP_PASSWORD_SECRET" "$(project_args)" >/dev/null 2>&1 ||
    die "run $0 backup-role first"

  step "APIs"
  gcloud services enable "$(project_args)" \
    cloudscheduler.googleapis.com logging.googleapis.com

  step "Media bucket gs://$media_bucket: $BACKUP_ACCOUNT may read its objects"
  gcloud storage buckets add-iam-policy-binding "gs://$media_bucket" "$(project_args)" \
    --member="serviceAccount:$account" --role=roles/storage.objectViewer \
    --condition=None >/dev/null

  step "Secrets readable by $BACKUP_ACCOUNT"
  for name in "$BACKUP_R2_ID_SECRET" "$BACKUP_R2_KEY_SECRET" "$BACKUP_PING_SECRET"; do
    ensure_backup_secret "$name"
  done
  store_hidden "$BACKUP_R2_ID_SECRET" "${ROTATE_BACKUP_R2_TOKEN:-0}" \
    "R2 access key id (Object Read & Write, this bucket only)" '^[0-9a-f]{32}$'
  store_hidden "$BACKUP_R2_KEY_SECRET" "${ROTATE_BACKUP_R2_TOKEN:-0}" \
    "R2 secret access key" '^[0-9a-f]{64}$'
  store_hidden "$BACKUP_PING_SECRET" "${ROTATE_BACKUP_PING_URL:-0}" \
    "The monitor's ping address" '^https://[A-Za-z0-9./_-]+$'

  step "Registry repository $BACKUP_REPOSITORY (immutable tags, no clean-up policy)"
  if ! gcloud artifacts repositories describe "$BACKUP_REPOSITORY" \
    "$(project_args)" --location="$REGION" >/dev/null 2>&1; then
    gcloud artifacts repositories create "$BACKUP_REPOSITORY" "$(project_args)" \
      --location="$REGION" --repository-format=docker --immutable-tags \
      --description="Portfolio backup job images ($ENVIRONMENT)"
  fi

  # Tagged by the content of its files, so an unchanged image is not rebuilt.
  registry="$REGION-docker.pkg.dev"
  tag="$(cd "$folder" && cat Dockerfile lib.sh backup.sh restore.sh "$recipient" |
    shasum -a 256 | cut -c1-16)"
  image="$registry/$GCP_PROJECT_ID/$BACKUP_REPOSITORY/backup"
  step "Image $image:$tag"
  if ! gcloud artifacts docker images describe "$image:$tag" "$(project_args)" >/dev/null 2>&1; then
    docker build --platform linux/amd64 --provenance=false \
      --build-arg "RECIPIENT=$recipient" -t "$image:$tag" "$folder"
    # A one-hour token, removed again whatever the push does.
    trap 'docker logout "https://$REGION-docker.pkg.dev" >/dev/null' EXIT
    gcloud auth print-access-token |
      docker login -u oauth2accesstoken --password-stdin "https://$registry" >/dev/null
    docker push "$image:$tag"
  fi
  digest="$(gcloud artifacts docker images describe "$image:$tag" "$(project_args)" \
    --format='value(image_summary.digest)')"
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || die "the image has no digest"

  step "Log bucket $BACKUP_JOB: $BACKUP_LOG_DAYS days, for this job's log only"
  # Before the first run. The project's other logs keep their 30 days.
  local verb=create
  ! gcloud logging buckets describe "$BACKUP_JOB" "$(project_args)" \
    --location="$REGION" >/dev/null 2>&1 || verb=update
  gcloud logging buckets "$verb" "$BACKUP_JOB" "$(project_args)" \
    --location="$REGION" --retention-days="$BACKUP_LOG_DAYS" \
    --description="Backup job log, kept as long as the dumps" >/dev/null
  verb=create
  ! gcloud logging sinks describe "$BACKUP_JOB" "$(project_args)" >/dev/null 2>&1 || verb=update
  gcloud logging sinks "$verb" "$BACKUP_JOB" \
    "logging.googleapis.com/projects/$GCP_PROJECT_ID/locations/$REGION/buckets/$BACKUP_JOB" \
    "$(project_args)" \
    --log-filter="resource.type=\"cloud_run_job\" AND resource.labels.job_name=\"$BACKUP_JOB\""

  step "Cloud Run job $BACKUP_JOB"
  # One retry covers a passing network failure; it starts a new folder.
  local environment="BACKUP_DB_HOST=$NEON_DIRECT_HOST"
  environment+=",BACKUP_REMOTE=r2:$r2_bucket,MEDIA_REMOTE=gcs:$media_bucket"
  environment+=",RCLONE_CONFIG_R2_ENDPOINT=$BACKUP_R2_ENDPOINT"
  local secrets="BACKUP_DB_PASSWORD=$BACKUP_PASSWORD_SECRET:latest"
  secrets+=",RCLONE_CONFIG_R2_ACCESS_KEY_ID=$BACKUP_R2_ID_SECRET:latest"
  secrets+=",RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=$BACKUP_R2_KEY_SECRET:latest"
  secrets+=",PING_URL=$BACKUP_PING_SECRET:latest"
  gcloud run jobs deploy "$BACKUP_JOB" "$(project_args)" --region="$REGION" \
    --image="$image@$digest" --service-account="$account" \
    --tasks=1 --parallelism=1 --max-retries=1 --task-timeout=1h \
    --cpu=1 --memory=1Gi \
    --set-env-vars="$environment" --set-secrets="$secrets" --quiet

  step "Schedule: $BACKUP_SCHEDULE UTC, started by $BACKUP_STARTER, which may do nothing else"
  ensure_service_account "$BACKUP_STARTER" "Scheduler: start the $ENVIRONMENT backup job"
  gcloud run jobs add-iam-policy-binding "$BACKUP_JOB" "$(project_args)" \
    --region="$REGION" --member="serviceAccount:$(sa_email "$BACKUP_STARTER")" \
    --role=roles/run.invoker >/dev/null

  step "Nobody else is let in: the job, its account, its secrets, its images"
  only_member "the job $BACKUP_JOB" "serviceAccount:$(sa_email "$BACKUP_STARTER")" \
    run jobs get-iam-policy "$BACKUP_JOB" --region="$REGION"
  only_member "the account $BACKUP_ACCOUNT" "" \
    iam service-accounts get-iam-policy "$account"
  only_member "the account $BACKUP_STARTER" "" \
    iam service-accounts get-iam-policy "$(sa_email "$BACKUP_STARTER")"
  only_member "the repository $BACKUP_REPOSITORY" "" \
    artifacts repositories get-iam-policy "$BACKUP_REPOSITORY" --location="$REGION"
  for name in "$BACKUP_PASSWORD_SECRET" "$BACKUP_R2_ID_SECRET" "$BACKUP_R2_KEY_SECRET" "$BACKUP_PING_SECRET"; do
    only_member "the secret $name" "serviceAccount:$account" secrets get-iam-policy "$name"
  done

  verb=create
  ! gcloud scheduler jobs describe "$BACKUP_JOB" "$(project_args)" \
    --location="$REGION" >/dev/null 2>&1 || verb=update
  gcloud scheduler jobs "$verb" http "$BACKUP_JOB" "$(project_args)" \
    --location="$REGION" --schedule="$BACKUP_SCHEDULE" --time-zone=Etc/UTC \
    --uri="https://run.googleapis.com/v2/projects/$GCP_PROJECT_ID/locations/$REGION/jobs/$BACKUP_JOB:run" \
    --http-method=POST --max-retry-attempts=2 \
    --oauth-service-account-email="$(sa_email "$BACKUP_STARTER")"

  cat <<EOF
== Done. Start the first backup now and wait for it:
gcloud run jobs execute $BACKUP_JOB --project=$GCP_PROJECT_ID --region=$REGION --wait
EOF
}

# The Cloud Monitoring API, for what gcloud offers only in its beta commands.
# monitoring <method> <path> [body]
monitoring() {
  local out status token args
  out="$(mktemp)"
  token="$(gcloud auth print-access-token)"
  args=(--config - --silent --max-time 60 --request "$1" --output "$out" --write-out '%{http_code}')
  [ -z "${3:-}" ] || args+=(--header 'Content-Type: application/json' --data "$3")
  status="$(printf 'header = "Authorization: Bearer %s"\n' "$token" |
    curl "${args[@]}" "https://monitoring.googleapis.com/v3/projects/$GCP_PROJECT_ID/$2")" || status="no response"
  if [ "$status" != 200 ]; then
    echo "provision: $1 $2 answered $status: $(jq -c '.error.message // empty' "$out" 2>/dev/null)" >&2
    rm -f "$out"
    return 1
  fi
  cat "$out"
  rm -f "$out"
}

provision_uptime() {
  need SITE_DOMAIN ALERT_EMAIL
  [ "$ENVIRONMENT" = production ] || die "only production's site is monitored"
  [[ "$SITE_DOMAIN" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ && "$SITE_DOMAIN" != *.pages.dev ]] ||
    die "SITE_DOMAIN must be the custom domain, without https://"
  [[ "$ALERT_EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+$ ]] || die "ALERT_EMAIL is not an e-mail address"
  local name="portfolio-$ENVIRONMENT-site" channel check policy

  step "Cloud Monitoring API"
  gcloud services enable monitoring.googleapis.com "$(project_args)"

  step "E-mail channel"
  channel="$(monitoring GET 'notificationChannels?pageSize=100' |
    jq -r --arg email "$ALERT_EMAIL" '[.notificationChannels[]? | select(.type == "email" and .labels.email_address == $email) | .name][0] // ""')"
  if [ -z "$channel" ]; then
    channel="$(monitoring POST notificationChannels \
      "$(jq -n --arg email "$ALERT_EMAIL" '{type: "email", displayName: "Owner", enabled: true, labels: {email_address: $email}}')" |
      jq -r .name)"
  fi
  [[ "$channel" =~ ^projects/[^/]+/notificationChannels/[0-9]+$ ]] || die "no notification channel"

  step "Check of https://$SITE_DOMAIN/ every 5 minutes"
  # The text is the page's own canonical link, so neither an error page nor
  # the Access login passes for the site. The API is never asked.
  check="$(gcloud monitoring uptime list-configs "$(project_args)" \
    --filter="displayName=$name" --format='value(name)')"
  if [ -z "$check" ]; then
    gcloud monitoring uptime create "$name" "$(project_args)" \
      --resource-type=uptime-url \
      --resource-labels="host=$SITE_DOMAIN,project_id=$GCP_PROJECT_ID" \
      --protocol=https --port=443 --path=/ --validate-ssl=true \
      --period=5 --timeout=10 --matcher-type=contains-string \
      --matcher-content="<link rel=\"canonical\" href=\"https://$SITE_DOMAIN/" >/dev/null
    check="$(gcloud monitoring uptime list-configs "$(project_args)" \
      --filter="displayName=$name" --format='value(name)')"
  else
    echo "== $name exists and is kept; to change it, delete it in the console first."
  fi
  check="${check##*/}"
  [[ "$check" =~ ^[A-Za-z0-9_-]+$ ]] || die "no single uptime check named $name"

  step "Alert: two regions fail for 5 minutes"
  policy="$(gcloud monitoring policies list "$(project_args)" \
    --filter="displayName=$name" --format='value(name)')"
  if [ -z "$policy" ]; then
    gcloud monitoring policies create "$(project_args)" --policy="$(jq -n \
      --arg name "$name" --arg check "$check" --arg channel "$channel" '{
        displayName: $name, enabled: true, combiner: "OR",
        notificationChannels: [$channel],
        alertStrategy: {notificationPrompts: ["OPENED", "CLOSED"]},
        conditions: [{
          displayName: "The public site does not answer",
          conditionThreshold: {
            filter: "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\" AND metric.label.check_id=\"\($check)\"",
            aggregations: [{
              alignmentPeriod: "1200s", perSeriesAligner: "ALIGN_NEXT_OLDER",
              crossSeriesReducer: "REDUCE_COUNT_FALSE", groupByFields: ["resource.label.*"]
            }],
            comparison: "COMPARISON_GT", thresholdValue: 1, duration: "300s",
            trigger: {count: 1}
          }
        }]
      }')" >/dev/null
  fi
  monitoring GET 'alertPolicies?pageSize=100' |
    jq -e --arg name "$name" --arg check "$check" --arg channel "$channel" '
      [.alertPolicies[]? | select(.displayName == $name)]
      | length == 1 and (.[0] | .enabled != false and (.notificationChannels | index($channel) != null)
        and (.conditions[0].conditionThreshold.filter | contains($check)))' >/dev/null ||
    die "the alert $name is missing, off, or belongs to another check or address; delete it in the console and run this again"
  cat <<EOF
== Done. Prove it once: in the console, change the text the check $name expects
to one the page does not have, wait for the e-mail (about 10 minutes), and
change it back.
EOF
}

provision_ruleset() {
  need GITHUB_REPOSITORY
  local repo="$GITHUB_REPOSITORY" app id body checks
  # Only GitHub Actions may report the checks, not any app or token.
  app="$(gh api apps/github-actions --jq .id)"
  [[ "$app" =~ ^[0-9]+$ ]] || die "GitHub Actions' app id is unknown"
  checks="$(printf '%s\n' "${REQUIRED_CHECKS[@]}" |
    jq -R --argjson app "$app" '{context: ., integration_id: $app}' | jq -s .)"
  body="$(jq -n --argjson checks "$checks" '{
    name: "main", target: "branch", enforcement: "active", bypass_actors: [],
    conditions: {ref_name: {include: ["refs/heads/main"], exclude: []}},
    rules: [
      {type: "deletion"},
      {type: "non_fast_forward"},
      {type: "pull_request", parameters: {
        required_approving_review_count: 0, dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false, require_last_push_approval: false,
        required_review_thread_resolution: false
      }},
      {type: "required_status_checks", parameters: {
        strict_required_status_checks_policy: false,
        required_status_checks: $checks
      }}
    ]
  }')"
  step "Ruleset main: pull request, ${#REQUIRED_CHECKS[@]} checks, no force push, no deletion, no bypass"
  id="$(gh api "repos/$repo/rulesets" --jq '[.[] | select(.name == "main") | .id][0] // ""')"
  if [ -z "$id" ]; then
    id="$(gh api -X POST "repos/$repo/rulesets" --input - --jq .id <<<"$body")"
  else
    gh api -X PUT "repos/$repo/rulesets/$id" --input - >/dev/null <<<"$body"
  fi
  # What GitHub now holds, compared with what was asked.
  gh api "repos/$repo/rulesets/$id" | jq -e --argjson want "$body" '
    .enforcement == "active" and .target == "branch"
    and .bypass_actors == [] and .conditions == $want.conditions
    and ([.rules[].type] | sort) == ([$want.rules[].type] | sort)
    and ([.rules[] | select(.type == "pull_request") | .parameters.required_approving_review_count] == [0])
    and ([.rules[] | select(.type == "required_status_checks") | .parameters
          | .strict_required_status_checks_policy, (.required_status_checks | map({context, integration_id}) | sort)]
        == [false, ($want.rules[3].parameters.required_status_checks | sort)])' >/dev/null ||
    die "the ruleset is not as intended; look at it on GitHub: Settings, Rules, Rulesets"
  echo "== Done, and read back."
}

# Every step but `ruleset` works on the project, which must be this
# environment's.
in_project() {
  check_project
  "$1"
}

case "${1:-}" in
gcp) in_project provision_gcp ;;
neon) in_project provision_neon ;;
probe) in_project provision_probe ;;
github) in_project provision_github ;;
gcp-variables) in_project provision_gcp_variables ;;
share-registry) in_project provision_share_registry ;;
image-registry) in_project provision_image_registry ;;
auth) in_project provision_auth ;;
admin-role) in_project provision_admin_role ;;
publish) in_project provision_publish ;;
media) in_project provision_media ;;
deploy-access) in_project provision_deploy_access ;;
backup-role) in_project provision_backup_role ;;
backup) in_project provision_backup ;;
uptime) in_project provision_uptime ;;
ruleset) provision_ruleset ;;
*)
  echo "usage: PROVISION_ENVIRONMENT=staging|production $0 gcp | neon | probe | github | gcp-variables | share-registry | image-registry | auth | admin-role | publish | media | deploy-access | backup-role | backup | uptime | ruleset" >&2
  exit 2
  ;;
esac
