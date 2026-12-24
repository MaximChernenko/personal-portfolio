#!/usr/bin/env bash
# deploy-site provisioning for staging (story 9.15; AD-11, AD-12, AD-22;
# README "Staging > Site"). Reviewed commands run by a person with an
# authenticated `gh` session; CI never runs this file. Owner Decision
# 2026-12-10: Cloudflare is provisioned with a short-lived provisioning token
# (Account: Cloudflare Pages Edit, Access: Apps and Policies Edit, Access:
# Service Tokens Edit), revoked afterwards. The CI deploy token is a separate
# Pages-Edit-only token the Owner enters with `gh secret set` (README).
#
#   tooling/site-release/provision.sh cloudflare   the Pages project (Direct
#       Upload, production branch main), the Access service tokens, and two
#       Access applications: every per-deployment and alias hostname (the
#       Owner's e-mail only), and /version.json (also both service tokens);
#       stores the deploy job's token pair and variables, the site's origin
#       for both jobs (story 18.1; the build job's environment must exist: run
#       `github` first), and the API's pair
#       in Secret Manager (story 9.12, Owner D1). The stable hostname's pages
#       and assets are public and noindex (FR-42, Owner decision
#       2026-12-19): no application covers them, and the read-back fails if
#       one does
#   tooling/site-release/provision.sh github       both deploy-site
#       environments (main only), the build job's variable, a new artifact key
#       in both environments, and a rotated export credential (the secret in
#       staging-site-build, its digest in `staging`)
#
# Each step can be re-run. `cloudflare` updates the applications in place and
# keeps an existing service token unless ROTATE_SERVICE_TOKEN=1 (the API's:
# ROTATE_API_SERVICE_TOKEN=1, which also recovers a pair that was created but
# not stored); `github`
# rotates the artifact key and the export credential every time (the API
# accepts the new credential from its next deploy, so run it before a `main`
# run, never between a `main` run's API deploy and its deploy-site build).
#
# Input, from the environment (preferred: nothing on disk) or, when present,
# a gitignored env file read as data (PROVISION_ENV_FILE, default
# .env.provision at the repository root):
#   CLOUDFLARE_PROVISION_TOKEN   cloudflare: the short-lived provisioning token;
#                                when unset on a terminal, read with `read -rs`
#   CLOUDFLARE_ACCOUNT_ID        cloudflare
#   ACCESS_OWNER_EMAIL           cloudflare: the one e-mail Access admits
#   PAGES_PROJECT                optional, default portfolio-site-staging
#   GITHUB_REPOSITORY            owner/repo
#   GCP_PROJECT_ID               cloudflare: the staging project whose Secret
#                                Manager holds the API's Access pair (the
#                                secrets exist: tooling/staging/provision.sh
#                                publish; gcloud signed in)
# Both Access applications admit only the One-time PIN identity provider
# when the token can read identity providers; otherwise every configured
# provider, which the step reports.
#
# Secrets are never printed, passed as arguments or written to files: they
# are generated into variables or read from API responses and piped to
# `gh secret set` or `gcloud secrets versions add --data-file=-`, which read
# stdin.
set -euo pipefail

CF_API="https://api.cloudflare.com/client/v4"
BUILD_ENV="staging-site-build"
DEPLOY_ENV="staging-site-deploy"
API_ENV="staging"
SERVICE_TOKEN_NAME="deploy-site-staging-version-reader"
API_SERVICE_TOKEN_NAME="api-staging-version-reader"
SITE_APP_NAME="portfolio-site-staging"
VERSION_APP_NAME="portfolio-site-staging-version"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

die() {
  echo "provision: $*" >&2
  exit 1
}
step() { echo "== $*"; }

# Reads only the known keys from the env file, if there is one, as data
# (never sourced); then prompts for the token on a terminal if still unset.
load_env_file() {
  local file="${PROVISION_ENV_FILE:-$ROOT/.env.provision}" key value
  [ -f "$file" ] || {
    PAGES_PROJECT="${PAGES_PROJECT:-portfolio-site-staging}"
    if [ -z "${CLOUDFLARE_PROVISION_TOKEN:-}" ] && [ -t 0 ]; then
      read -rsp "Cloudflare provisioning token (hidden): " CLOUDFLARE_PROVISION_TOKEN
      echo
    fi
    return 0
  }
  while IFS='=' read -r key value || [ -n "$key" ]; do
    value="${value%$'\r'}"
    value="${value#\"}"
    value="${value%\"}"
    case "$key" in
      CLOUDFLARE_PROVISION_TOKEN | CLOUDFLARE_ACCOUNT_ID | ACCESS_OWNER_EMAIL | PAGES_PROJECT)
        printf -v "$key" '%s' "$value"
        ;;
    esac
  done <"$file"
  PAGES_PROJECT="${PAGES_PROJECT:-portfolio-site-staging}"
}

need() {
  local name
  for name in "$@"; do
    [ -n "${!name:-}" ] || die "$name is not set"
  done
}

# cf METHOD PATH [JSON]: the Cloudflare API with the provisioning token on
# stdin. Prints the response body (on stdout, for jq) and fails on an
# unsuccessful answer with its error codes and messages only.
cf() {
  local method="$1" route="$2" body="${3:-}" out
  out="$(mktemp)"
  local args=(--config - --silent --max-time 60 --request "$method" --output "$out" --write-out '%{http_code}')
  [ -n "$body" ] && args+=(--header 'Content-Type: application/json' --data "$body")
  local status
  status="$(printf 'header = "Authorization: Bearer %s"\n' "$CLOUDFLARE_PROVISION_TOKEN" |
    curl "${args[@]}" "$CF_API$route")" || status="no response"
  if ! jq -e '.success == true' "$out" >/dev/null 2>&1; then
    echo "provision: $method $route answered $status: $(jq -c '[.errors[]? | {code, message}]' "$out" 2>/dev/null)" >&2
    rm -f "$out"
    return 1
  fi
  cat "$out"
  rm -f "$out"
}

ensure_environment() {
  local repo="$GITHUB_REPOSITORY" name="$1" policies
  step "Environment $name, deployable from main only"
  gh api -X PUT "repos/$repo/environments/$name" \
    -F 'deployment_branch_policy[protected_branches]=false' \
    -F 'deployment_branch_policy[custom_branch_policies]=true' >/dev/null
  policies="$(gh api "repos/$repo/environments/$name/deployment-branch-policies" \
    --jq '.branch_policies[].name')"
  if ! grep -qx main <<<"$policies"; then
    gh api -X POST "repos/$repo/environments/$name/deployment-branch-policies" \
      -f name=main -f type=branch >/dev/null
  fi
}

# The JSON body of one self-hosted Access application.
app_body() {
  local name="$1" destinations="$2" policies="$3"
  jq -n --arg name "$name" --argjson destinations "$destinations" --argjson policies "$policies" \
    --argjson idps "$idps" '{
    name: $name,
    type: "self_hosted",
    domain: $destinations[0].uri,
    destinations: $destinations,
    policies: $policies,
    allowed_idps: $idps,
    session_duration: "24h",
    app_launcher_visible: false,
    auto_redirect_to_identity: ($idps | length == 1)
  }'
}

# Creates the application named in the body, or updates it in place.
upsert_app() {
  local body="$1" name id
  name="$(jq -r .name <<<"$body")"
  id="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/apps?per_page=100" |
    jq -r --arg name "$name" '.result[] | select(.name == $name) | .id' | head -n 1)"
  if [ -z "$id" ]; then
    cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/apps" "$body" >/dev/null
    echo "created Access application $name"
  else
    cf PUT "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/apps/$id" "$body" >/dev/null
    echo "updated Access application $name"
  fi
}

provision_cloudflare() {
  load_env_file
  need CLOUDFLARE_PROVISION_TOKEN CLOUDFLARE_ACCOUNT_ID ACCESS_OWNER_EMAIL GITHUB_REPOSITORY GCP_PROJECT_ID
  [[ "$CLOUDFLARE_ACCOUNT_ID" =~ ^[0-9a-f]{32}$ ]] || die "CLOUDFLARE_ACCOUNT_ID is not 32 hex characters"
  [[ "$PAGES_PROJECT" =~ ^[a-z0-9][a-z0-9-]{0,57}$ ]] || die "PAGES_PROJECT is not a Pages project name"
  local repo="$GITHUB_REPOSITORY" project subdomain token_id credentials api_token_id

  step "Pages project (Direct Upload, production branch main)"
  if ! project="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PAGES_PROJECT" 2>/dev/null)"; then
    project="$(cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects" \
      "$(jq -n --arg name "$PAGES_PROJECT" '{name: $name, production_branch: "main"}')")"
    echo "created the Pages project"
  fi
  [ "$(jq -r .result.production_branch <<<"$project")" = "main" ] || die "the project's production branch is not main"
  subdomain="$(jq -r .result.subdomain <<<"$project")"
  [[ "$subdomain" =~ ^[a-z0-9-]+\.pages\.dev$ ]] || die "unexpected project subdomain"

  step "Access service token (reads /version.json only)"
  token_id="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/service_tokens?per_page=100" |
    jq -r --arg name "$SERVICE_TOKEN_NAME" '.result[] | select(.name == $name) | .id' | head -n 1)"
  credentials=""
  if [ -z "$token_id" ]; then
    credentials="$(cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/service_tokens" \
      "$(jq -n --arg name "$SERVICE_TOKEN_NAME" '{name: $name, duration: "8760h"}')")"
    token_id="$(jq -r .result.id <<<"$credentials")"
    echo "created the service token (expires in 1 year)"
  elif [ "${ROTATE_SERVICE_TOKEN:-0}" = "1" ]; then
    credentials="$(cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/service_tokens/$token_id/rotate")"
    echo "rotated the service token"
  fi
  if [ -n "$credentials" ]; then
    jq -j .result.client_id <<<"$credentials" | gh secret set CF_ACCESS_CLIENT_ID --repo "$repo" --env "$DEPLOY_ENV"
    jq -j .result.client_secret <<<"$credentials" | gh secret set CF_ACCESS_CLIENT_SECRET --repo "$repo" --env "$DEPLOY_ENV"
    unset credentials
  fi

  step "The API's Access service token (reads /version.json only; story 9.12)"
  # Both secrets must exist before a token is created or rotated: its secret
  # is returned once, so a failed store would lose it.
  local secret
  for secret in staging-site-access-client-id staging-site-access-client-secret; do
    gcloud secrets describe "$secret" --project="$GCP_PROJECT_ID" >/dev/null 2>&1 ||
      die "secret $secret is missing in $GCP_PROJECT_ID: run tooling/staging/provision.sh publish first"
  done
  api_token_id="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/service_tokens?per_page=100" |
    jq -r --arg name "$API_SERVICE_TOKEN_NAME" '.result[] | select(.name == $name) | .id' | head -n 1)"
  credentials=""
  if [ -z "$api_token_id" ]; then
    credentials="$(cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/service_tokens" \
      "$(jq -n --arg name "$API_SERVICE_TOKEN_NAME" '{name: $name, duration: "8760h"}')")"
    api_token_id="$(jq -r .result.id <<<"$credentials")"
    echo "created the API's service token (expires in 1 year)"
  elif [ "${ROTATE_API_SERVICE_TOKEN:-0}" = "1" ]; then
    credentials="$(cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/service_tokens/$api_token_id/rotate")"
    echo "rotated the API's service token"
  fi
  if [ -n "$credentials" ]; then
    jq -j .result.client_id <<<"$credentials" |
      gcloud secrets versions add staging-site-access-client-id --project="$GCP_PROJECT_ID" --data-file=- >/dev/null
    jq -j .result.client_secret <<<"$credentials" |
      gcloud secrets versions add staging-site-access-client-secret --project="$GCP_PROJECT_ID" --data-file=- >/dev/null
    unset credentials
    echo "stored the API's pair in Secret Manager; the API reads it from its next deploy"
  fi

  step "Access applications"
  local owner service idps
  # The One-time PIN identity provider, when this token may read providers.
  local providers
  if providers="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/identity_providers" 2>/dev/null)"; then
    echo "identity providers: $(jq -c '[.result[]? | .type]' <<<"$providers")"
    idps="$(jq -c '[.result[]? | select(.type == "onetimepin") | .id]' <<<"$providers")"
    if [ "$(jq length <<<"$idps")" = "1" ]; then
      echo "pinning both applications to the One-time PIN identity provider"
    else
      idps="[]"
      echo "provision: no single One-time PIN provider is listed; the applications admit every configured provider" >&2
    fi
  else
    idps="[]"
    echo "provision: identity providers are not readable with this token; the applications admit every configured provider" >&2
  fi
  owner="$(jq -n --arg email "$ACCESS_OWNER_EMAIL" \
    '{name: "Owner", decision: "allow", include: [{email: {email: $email}}]}')"
  service="$(jq -n --arg id "$token_id" \
    '{name: "deploy-site version reader", decision: "non_identity", include: [{service_token: {token_id: $id}}]}')"
  local api_service
  api_service="$(jq -n --arg id "$api_token_id" \
    '{name: "API version reader", decision: "non_identity", include: [{service_token: {token_id: $id}}]}')"
  # Per-deployment and alias hostnames only: the stable hostname is public.
  upsert_app "$(app_body "$SITE_APP_NAME" \
    "$(jq -n --arg host "$subdomain" '[{type: "public", uri: ("*." + $host)}]')" \
    "$(jq -n --argjson owner "$owner" '[$owner]')")"
  upsert_app "$(app_body "$VERSION_APP_NAME" \
    "$(jq -n --arg host "$subdomain" '[{type: "public", uri: ($host + "/version.json")}]')" \
    "$(jq -n --argjson owner "$owner" --argjson service "$service" --argjson api "$api_service" '[$service, $api, $owner]')")"

  step "Read back"
  local apps
  apps="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/access/apps?per_page=100")"
  jq -c \
    --arg a "$SITE_APP_NAME" --arg b "$VERSION_APP_NAME" --argjson providers "${providers:-null}" '
    .result[] | select(.name == $a or .name == $b) | {
      name,
      destinations: [.destinations[]?.uri | sub("^[^.]+\\.pages\\.dev"; "<site>") | sub("^\\*\\.[^.]+\\.pages\\.dev"; "*.<site>")],
      allowed_idps: [.allowed_idps[]? as $id | ($providers.result // [] | map(select(.id == $id)) | .[0].type // "unknown")],
      auto_redirect_to_identity,
      policies: [.policies[]? | {decision, include: [.include[]? | keys[0]]}]
    }' <<<"$apps"
  # The access model, checked on what Cloudflare now holds: no application
  # covers the stable hostname but the /version.json one, which admits both
  # service tokens; the site application covers the wildcard.
  jq -e --arg host "$subdomain" --arg site "$SITE_APP_NAME" --arg version "$VERSION_APP_NAME" \
    --arg token "$token_id" --arg api "$api_token_id" '
    [.result[] | (.destinations[]?.uri // empty) | select(. == $host or startswith($host + "/"))] == [$host + "/version.json"]
    and ([.result[] | select(.name == $site) | .destinations[]?.uri] == ["*." + $host])
    and ([.result[] | select(.name == $version) | .policies[]?.include[]?.service_token.token_id // empty] | sort == ([$token, $api] | sort))
  ' <<<"$apps" >/dev/null ||
    die "the Access applications do not match the staging access model (README \"Staging > Site\")"
  echo "the stable hostname is public; /version.json and *.<site> stay behind Access"

  step "Deploy job variables"
  gh variable set CLOUDFLARE_ACCOUNT_ID --repo "$repo" --env "$DEPLOY_ENV" --body "$CLOUDFLARE_ACCOUNT_ID"
  gh variable set PAGES_PROJECT --repo "$repo" --env "$DEPLOY_ENV" --body "$PAGES_PROJECT"
  gh variable set SITE_ORIGIN --repo "$repo" --env "$DEPLOY_ENV" --body "https://$subdomain"

  step "Build job's site origin (canonical links and link previews; story 18.1)"
  gh variable set SITE_ORIGIN --repo "$repo" --env "$BUILD_ENV" --body "https://$subdomain"
  echo "== Done. Revoke the provisioning token now."
}

provision_github() {
  need GITHUB_REPOSITORY
  local repo="$GITHUB_REPOSITORY" api_url key credential digest
  ensure_environment "$BUILD_ENV"
  ensure_environment "$DEPLOY_ENV"

  step "Build job variable"
  api_url="$(gh variable get STAGING_URL --repo "$repo" --env "$API_ENV")"
  [[ "$api_url" =~ ^https://[a-z0-9.-]+$ ]] || die "the $API_ENV environment's STAGING_URL is not an https origin"
  gh variable set SITE_EXPORT_URL --repo "$repo" --env "$BUILD_ENV" --body "$api_url/api/export"

  step "Artifact key (both environments)"
  key="$(openssl rand -hex 32)"
  printf '%s' "$key" | gh secret set SITE_ARTIFACT_KEY --repo "$repo" --env "$BUILD_ENV"
  printf '%s' "$key" | gh secret set SITE_ARTIFACT_KEY --repo "$repo" --env "$DEPLOY_ENV"
  unset key

  step "Export credential (rotated: secret for the build job, digest for the API)"
  credential="$(openssl rand -hex 32)"
  digest="$(printf '%s' "$credential" | shasum -a 256 | cut -d' ' -f1)"
  printf '%s' "$credential" | gh secret set SITE_EXPORT_CREDENTIAL --repo "$repo" --env "$BUILD_ENV"
  unset credential
  gh variable set EXPORT_CREDENTIAL_SHA256 --repo "$repo" --env "$API_ENV" --body "$digest"
  echo "== Done. The API accepts the new credential from its next deploy (a main run)."
}

case "${1:-}" in
cloudflare) provision_cloudflare ;;
github) provision_github ;;
*)
  echo "usage: $0 cloudflare | github" >&2
  exit 2
  ;;
esac
