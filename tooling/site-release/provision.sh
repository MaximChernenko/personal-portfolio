#!/usr/bin/env bash
# deploy-site provisioning of one environment, staging or production (stories
# 9.15 and 19.1; AD-11, AD-12, AD-22; docs/operations.md "Provisioning").
# Reviewed commands run by a person with an authenticated `gh` session; CI
# never runs this file. Owner Decision 2026-12-10: Cloudflare is provisioned
# with a short-lived provisioning token (Account: Cloudflare Pages Edit,
# Access: Apps and Policies Edit, Access: Service Tokens Edit; production also,
# on its zone only: Zone Read, Zone Settings Edit, DNS Edit, Single Redirect
# Edit, Bot Management Edit), revoked afterwards. The CI deploy token is a
# separate Pages-Edit-only token the Owner enters with `gh secret set`.
#
# PROVISION_ENVIRONMENT, `staging` or `production` (`<env>`), is required and
# has no default.
#
#   tooling/site-release/provision.sh cloudflare   the Pages project (Direct
#       Upload, production branch main), the Access service tokens, and two
#       Access applications: every per-deployment and alias hostname (the
#       Owner's e-mail only), and /version.json (also both service tokens);
#       stores the deploy job's token pair and variables, the site's origin
#       for both jobs and the API (stories 8.8, 18.1; the environments must
#       exist: run `github` first), and the API's pair in Secret Manager (story
#       9.12, Owner D1). The site's pages and assets are public and noindex
#       (FR-42, Owner decision 2026-12-19): no application covers them, and the
#       read-back fails if one does.
#       Production adds (story 19.1): the custom domain with its DNS records,
#       `www` sent to it, and no mail in its name; Access on the project's
#       whole pages.dev address, so the domain is the only public one; the
#       zone settings that keep Cloudflare from rewriting pages; and the
#       purge-only token, entered at a hidden prompt and tried out
#   tooling/site-release/provision.sh github       both deploy-site
#       environments (main only), the build job's variable, a new artifact key
#       in both environments, and a rotated export credential (the secret in
#       <env>-site-build, its digest in `<env>`)
#
# Each step can be re-run. `cloudflare` updates the applications in place and
# keeps an existing service token unless ROTATE_SERVICE_TOKEN=1 (the API's:
# ROTATE_API_SERVICE_TOKEN=1, which also recovers a pair that was created but
# not stored; the purge token's: ROTATE_PURGE_TOKEN=1); `github`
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
#   PAGES_PROJECT                optional, default portfolio-site-<env>
#   SITE_DOMAIN                  cloudflare, production only: the custom domain,
#                                without https:// and without www, whose zone is
#                                active in this account
#   GITHUB_REPOSITORY            owner/repo
#   GCP_PROJECT_ID               cloudflare: the environment's project, whose
#                                Secret Manager holds the API's Access pair (the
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
ENVIRONMENT="${PROVISION_ENVIRONMENT:-}"
case "$ENVIRONMENT" in
staging) OTHER="production" PREFIX="STAGING" ;;
production) OTHER="staging" PREFIX="PRODUCTION" ;;
*)
  echo "provision: PROVISION_ENVIRONMENT must be staging or production; it has no default" >&2
  exit 2
  ;;
esac
BUILD_ENV="$ENVIRONMENT-site-build"
DEPLOY_ENV="$ENVIRONMENT-site-deploy"
API_ENV="$ENVIRONMENT"
SERVICE_TOKEN_NAME="deploy-site-$ENVIRONMENT-version-reader"
API_SERVICE_TOKEN_NAME="api-$ENVIRONMENT-version-reader"
ACCESS_ID_SECRET="$ENVIRONMENT-site-access-client-id"
ACCESS_SECRET_SECRET="$ENVIRONMENT-site-access-client-secret"
SITE_APP_NAME="portfolio-site-$ENVIRONMENT"
VERSION_APP_NAME="portfolio-site-$ENVIRONMENT-version"
# What is left to do by hand; not empty, the step ends with an error.
TODO=""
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
    PAGES_PROJECT="${PAGES_PROJECT:-portfolio-site-$ENVIRONMENT}"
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
      CLOUDFLARE_PROVISION_TOKEN | CLOUDFLARE_ACCOUNT_ID | ACCESS_OWNER_EMAIL | PAGES_PROJECT | SITE_DOMAIN)
        printf -v "$key" '%s' "$value"
        ;;
    esac
  done <"$file"
  PAGES_PROJECT="${PAGES_PROJECT:-portfolio-site-$ENVIRONMENT}"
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

todo() {
  TODO+="
- $*"
}

# A DNS record, created when nothing of its type and purpose has the name. One
# with another value is never changed: someone put it there.
# ensure_record <zone> <type> <name> <content> <proxied> [prefix that marks it]
ensure_record() {
  local zone="$1" type="$2" name="$3" content="$4" proxied="$5" mark="${6:-}" found
  found="$(cf GET "/zones/$zone/dns_records?type=$type&name=$name&per_page=100" |
    jq -r --arg mark "$mark" '.result[] | (.content | ltrimstr("\"") | rtrimstr("\"")) as $c
      | select($c | startswith($mark)) | "\($c) \(.proxied // false)"')"
  if [ -z "$found" ]; then
    [ "$type" != TXT ] || content="\"$content\""
    cf POST "/zones/$zone/dns_records" "$(jq -n --arg type "$type" --arg name "$name" \
      --arg content "$content" --argjson proxied "$proxied" \
      '{type: $type, name: $name, content: $content, proxied: $proxied, ttl: 1}')" >/dev/null
    echo "created $type for ${name%%.*}"
  elif [ "$found" != "$content $proxied" ]; then
    todo "DNS: the $type record of $name is \"$found\", not \"$content $proxied\""
  fi
}

# Settings of the zone that would change the site on its way out, or weaken
# it. deploy-site compares the served pages with the release on every run, so
# what this list misses is found there.
provision_zone_settings() {
  local zone="$1" setting value served bots
  step "Zone settings: Cloudflare serves the pages as released"
  while read -r setting value; do
    cf PATCH "/zones/$zone/settings/$setting" "{\"value\":$value}" >/dev/null </dev/null ||
      { todo "zone setting $setting: set it to $value"; continue; }
    served="$(cf GET "/zones/$zone/settings/$setting" </dev/null | jq -c .result.value)"
    [ "$served" = "$value" ] || todo "zone setting $setting is $served, not $value"
  done <<'EOF'
email_obfuscation "off"
rocket_loader "off"
automatic_https_rewrites "off"
always_online "off"
browser_cache_ttl 0
always_use_https "on"
min_tls_version "1.2"
ssl "strict"
EOF
  # No injected bot script, no managed robots.txt.
  cf PUT "/zones/$zone/bot_management" \
    '{"fight_mode":false,"enable_js":false,"bot_preference_sync_enabled":false}' >/dev/null || true
  if bots="$(cf GET "/zones/$zone/bot_management")" && jq -e '.result
    | [.fight_mode, .enable_js, .bot_preference_sync_enabled, .is_robots_txt_managed]
    | all(. != true)' <<<"$bots" >/dev/null; then
    echo "Bot Fight Mode, its script and the managed robots.txt are off"
  else
    todo "Security, Bots: turn off Bot Fight Mode, JavaScript detections and the managed robots.txt"
  fi
  # Automatic analytics has no documented switch per zone, so it is only read.
  if served="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/rum/site_info/list?per_page=100" 2>/dev/null)"; then
    jq -e --arg zone "$zone" '[.result[]? | select(.ruleset.zone_tag == $zone and .auto_install == true)] == []' \
      <<<"$served" >/dev/null || todo "Web Analytics: turn off the automatic setup for the domain"
  else
    echo "provision: this token cannot read Web Analytics; check by hand that it is off for the domain" >&2
  fi
}

# `www` answers with a permanent redirect to the same path on the domain.
provision_www_redirect() {
  local zone="$1" route rules body
  route="/zones/$zone/rulesets/phases/http_request_dynamic_redirect/entrypoint"
  step "www goes to the domain"
  body="$(jq -n --arg domain "$SITE_DOMAIN" '{rules: [{
    description: "www to the domain", enabled: true, action: "redirect",
    expression: "(http.host eq \"www.\($domain)\")",
    action_parameters: {from_value: {
      status_code: 301, preserve_query_string: true,
      target_url: {expression: "concat(\"https://\($domain)\", http.request.uri.path)"}
    }}
  }]}')"
  # A zone without redirects answers 404; the list tells that from an error.
  rules="$(cf GET "/zones/$zone/rulesets" |
    jq '[.result[] | select(.phase == "http_request_dynamic_redirect" and .kind == "zone")] | length')"
  if [ "$rules" != 0 ]; then
    cf GET "$route" | jq -e '[.result.rules[]?.description] - ["www to the domain"] == []' >/dev/null ||
      { todo "Rules, Redirect Rules: the zone has other redirects; add www by hand"; return; }
  fi
  cf PUT "$route" "$body" >/dev/null
  cf GET "$route" | jq -e --argjson want "$body" '
    .result.rules | length == 1 and (.[0] | .enabled
      and .expression == $want.rules[0].expression
      and .action_parameters.from_value.target_url == $want.rules[0].action_parameters.from_value.target_url)' \
    >/dev/null || die "the www redirect is not as intended"
}

# The purge-only token (AD-12, AD-22): it must purge this zone and do nothing
# else, or whoever steals it from the deploy job could do more.
provision_purge_token() {
  local zone="$1" repo="$GITHUB_REPOSITORY" token stored
  step "Purge token (Zone, Cache Purge, this zone only)"
  stored="$(gh secret list --repo "$repo" --env "$DEPLOY_ENV" --json name --jq '.[].name')"
  if grep -qx CLOUDFLARE_PURGE_TOKEN <<<"$stored" && [ "${ROTATE_PURGE_TOKEN:-0}" != 1 ]; then
    echo "== It is stored already and kept (rotation: ROTATE_PURGE_TOKEN=1)."
    return
  fi
  [ -t 0 ] || die "the purge token is read from a terminal only"
  read -rsp "Cloudflare purge token (hidden): " token
  echo
  [[ "$token" =~ ^[A-Za-z0-9_-]{30,200}$ ]] || { unset token; die "that is not a Cloudflare API token"; }
  CLOUDFLARE_PROVISION_TOKEN="$token" cf POST "/zones/$zone/purge_cache" \
    "{\"files\":[\"https://$SITE_DOMAIN/provision-check\"]}" >/dev/null || { unset token; die "that token cannot purge the zone"; }
  if CLOUDFLARE_PROVISION_TOKEN="$token" cf GET "/zones/$zone/settings" >/dev/null 2>&1 ||
    CLOUDFLARE_PROVISION_TOKEN="$token" cf GET "/zones/$zone/dns_records" >/dev/null 2>&1 ||
    CLOUDFLARE_PROVISION_TOKEN="$token" cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects" >/dev/null 2>&1; then
    unset token
    die "that token can do more than purge; create one with Zone, Cache Purge only"
  fi
  printf '%s' "$token" | gh secret set CLOUDFLARE_PURGE_TOKEN --repo "$repo" --env "$DEPLOY_ENV"
  unset token
}

# Production's custom domain (story 19.1), after Access covers the pages.dev
# address and /version.json.
provision_domain() {
  local zone="$1" subdomain="$2" domains status
  provision_zone_settings "$zone"

  step "Custom domain on the Pages project"
  domains="/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PAGES_PROJECT/domains"
  if [ "$(cf GET "$domains" | jq --arg name "$SITE_DOMAIN" '[.result[] | select(.name == $name)] | length')" = 0 ]; then
    cf POST "$domains" "$(jq -n --arg name "$SITE_DOMAIN" '{name: $name}')" >/dev/null
  fi

  step "DNS: the domain, www, and no mail in its name"
  ensure_record "$zone" CNAME "$SITE_DOMAIN" "$subdomain" true
  ensure_record "$zone" CNAME "www.$SITE_DOMAIN" "$SITE_DOMAIN" true
  ensure_record "$zone" TXT "$SITE_DOMAIN" "v=spf1 -all" false "v=spf1"
  ensure_record "$zone" TXT "_dmarc.$SITE_DOMAIN" "v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s" false "v=DMARC1"
  status="$(cf GET "$domains" | jq -r --arg name "$SITE_DOMAIN" '.result[] | select(.name == $name) | .status')"
  [ "$status" = active ] ||
    todo "the custom domain is still \"$status\"; run this step again in a few minutes"

  provision_www_redirect "$zone"
  provision_purge_token "$zone"
}

provision_cloudflare() {
  load_env_file
  need CLOUDFLARE_PROVISION_TOKEN CLOUDFLARE_ACCOUNT_ID ACCESS_OWNER_EMAIL GITHUB_REPOSITORY GCP_PROJECT_ID
  [[ "$CLOUDFLARE_ACCOUNT_ID" =~ ^[0-9a-f]{32}$ ]] || die "CLOUDFLARE_ACCOUNT_ID is not 32 hex characters"
  [[ "$PAGES_PROJECT" =~ ^[a-z0-9][a-z0-9-]{0,57}$ ]] || die "PAGES_PROJECT is not a Pages project name"
  # The name is the only thing that tells the two projects of one account apart.
  [[ "$PAGES_PROJECT" != *"$OTHER"* ]] || die "PAGES_PROJECT $PAGES_PROJECT is $OTHER's, not $ENVIRONMENT's"
  local repo="$GITHUB_REPOSITORY" project subdomain token_id credentials api_token_id host zone=""
  if [ "$ENVIRONMENT" = production ]; then
    need SITE_DOMAIN
    [[ "$SITE_DOMAIN" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ && "$SITE_DOMAIN" != *.pages.dev && "$SITE_DOMAIN" != www.* ]] ||
      die "SITE_DOMAIN must be the custom domain, without https:// and without www"
    zone="$(cf GET "/zones?name=$SITE_DOMAIN&account.id=$CLOUDFLARE_ACCOUNT_ID" |
      jq -r '[.result[] | select(.status == "active") | .id][0] // ""')"
    [[ "$zone" =~ ^[0-9a-f]{32}$ ]] || die "this account has no active zone for the domain"
  fi

  step "Pages project (Direct Upload, production branch main)"
  if ! project="$(cf GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PAGES_PROJECT" 2>/dev/null)"; then
    project="$(cf POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects" \
      "$(jq -n --arg name "$PAGES_PROJECT" '{name: $name, production_branch: "main"}')")"
    echo "created the Pages project"
  fi
  [ "$(jq -r .result.production_branch <<<"$project")" = "main" ] || die "the project's production branch is not main"
  subdomain="$(jq -r .result.subdomain <<<"$project")"
  [[ "$subdomain" =~ ^[a-z0-9-]+\.pages\.dev$ ]] || die "unexpected project subdomain"
  # The one public address: the custom domain, or staging's pages.dev one.
  host="${SITE_DOMAIN:-}"
  [ "$ENVIRONMENT" = production ] || host="$subdomain"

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
  for secret in "$ACCESS_ID_SECRET" "$ACCESS_SECRET_SECRET"; do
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
      gcloud secrets versions add "$ACCESS_ID_SECRET" --project="$GCP_PROJECT_ID" --data-file=- >/dev/null
    jq -j .result.client_secret <<<"$credentials" |
      gcloud secrets versions add "$ACCESS_SECRET_SECRET" --project="$GCP_PROJECT_ID" --data-file=- >/dev/null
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
  # Per-deployment and alias hostnames; production's stable pages.dev address
  # too, because the domain serves the same pages.
  local covered
  covered="$(jq -n --arg host "$subdomain" --arg environment "$ENVIRONMENT" \
    '["*." + $host] + (if $environment == "production" then [$host] else [] end)')"
  upsert_app "$(app_body "$SITE_APP_NAME" \
    "$(jq 'map({type: "public", uri: .})' <<<"$covered")" \
    "$(jq -n --argjson owner "$owner" '[$owner]')")"
  upsert_app "$(app_body "$VERSION_APP_NAME" \
    "$(jq -n --arg host "$host" '[{type: "public", uri: ($host + "/version.json")}]')" \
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
  # covers the public address but the /version.json one, which admits both
  # service tokens; the site application covers the rest.
  jq -e --arg host "$host" --argjson covered "$covered" --arg site "$SITE_APP_NAME" --arg version "$VERSION_APP_NAME" \
    --arg token "$token_id" --arg api "$api_token_id" '
    [.result[] | (.destinations[]?.uri // empty) | select(. == $host or startswith($host + "/"))] == [$host + "/version.json"]
    and ([.result[] | select(.name == $site) | .destinations[]?.uri] | sort == ($covered | sort))
    and ([.result[] | select(.name == $version) | .policies[]?.include[]?.service_token.token_id // empty] | sort == ([$token, $api] | sort))
  ' <<<"$apps" >/dev/null ||
    die "the Access applications do not match the access model (docs/operations.md \"Restricting the public site\")"
  echo "the site's address is public; /version.json and ${covered//[$'\n']/} stay behind Access"

  [ -z "$zone" ] || provision_domain "$zone" "$subdomain"

  step "Deploy job variables"
  gh variable set CLOUDFLARE_ACCOUNT_ID --repo "$repo" --env "$DEPLOY_ENV" --body "$CLOUDFLARE_ACCOUNT_ID"
  gh variable set PAGES_PROJECT --repo "$repo" --env "$DEPLOY_ENV" --body "$PAGES_PROJECT"
  gh variable set SITE_ORIGIN --repo "$repo" --env "$DEPLOY_ENV" --body "https://$host"
  [ -z "$zone" ] || gh variable set CLOUDFLARE_ZONE_ID --repo "$repo" --env "$DEPLOY_ENV" --body "$zone"

  step "The site's origin for the build job (story 18.1) and the API (story 8.8)"
  gh variable set SITE_ORIGIN --repo "$repo" --env "$BUILD_ENV" --body "https://$host"
  gh variable set SITE_ORIGIN --repo "$repo" --env "$API_ENV" --body "https://$host"
  if [ -n "$TODO" ]; then
    echo "== Not finished:$TODO" >&2
    exit 1
  fi
  echo "== Done. Revoke the provisioning token now."
}

provision_github() {
  need GITHUB_REPOSITORY
  local repo="$GITHUB_REPOSITORY" api_url key credential digest
  ensure_environment "$BUILD_ENV"
  ensure_environment "$DEPLOY_ENV"

  step "Build job variable"
  api_url="$(gh variable get "${PREFIX}_URL" --repo "$repo" --env "$API_ENV")"
  [[ "$api_url" =~ ^https://[a-z0-9.-]+$ ]] || die "the $API_ENV environment's ${PREFIX}_URL is not an https origin"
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
  echo "usage: PROVISION_ENVIRONMENT=staging|production $0 cloudflare | github" >&2
  exit 2
  ;;
esac
