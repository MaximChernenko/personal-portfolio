# Operations

How to run staging: what only a person can do, and what to do when something goes wrong. The scripts and workflows document themselves; this file holds the rest. What has been verified on the real environment is in [staging-checklist.md](staging-checklist.md). There is no production environment yet.

## Provisioning

Two idempotent scripts, run by the Owner and never by CI. Their header comments list every step, variable and side effect.

- [`tooling/staging/provision.sh`](../tooling/staging/provision.sh): Google Cloud, Neon and the `staging` environment on GitHub.
- [`tooling/site-release/provision.sh`](../tooling/site-release/provision.sh): Cloudflare Pages, Cloudflare Access and the two `deploy-site` environments.

They need `gcloud` and `gh` signed in as the Owner, with `GCP_PROJECT_ID` and `GITHUB_REPOSITORY` set. For a new environment:

1. Create the Google Cloud project with billing and the Neon project (PostgreSQL 18, `aws-eu-central-1`), and turn on MFA for both accounts.
2. Run `tooling/staging/provision.sh` with `gcp`, `neon`, `probe`, `github`, `auth`, `admin-role`, `publish` and `media`, in this order. After `gcp`, set the Cloud Run spend cap ($5 a month) in the console: `gcloud` cannot. Before `publish`, create the [dispatch token](#the-github-dispatch-token).
3. In the Cloudflare dashboard, create a short-lived provisioning token (Pages Edit, Access: Apps and Policies Edit, Access: Service Tokens Edit) and the CI deploy token (Pages Edit only).
4. Run `tooling/site-release/provision.sh` with `github`, then `cloudflare`, then revoke the provisioning token.
5. Store the deploy token: `gh secret set CLOUDFLARE_API_TOKEN --env staging-site-deploy`.
6. Merge to `main`, watch the staging jobs and record the result in the checklist.

If `media` stops because the new role "does not exist", wait a minute and run it again: Google needs time to register it.

A new database also needs `REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC` (`neon-roles.sql` does it): PostgreSQL lets every role create temporary tables by default.

### Proxy trust

`TRUST_PROXY_HOPS` is measured with `provision.sh probe`, never assumed. On Cloud Run it is 1. Cloud Run passes the client's `X-Forwarded-Host` through unchanged, so product code must never use `request.host` or `request.hostname` for an origin or a security decision.

## Deployments

A push to `main` deploys the API and the site. `deploy-site` also runs after a Publish, from [Rebuild site] in the CMS, and by hand from the Actions tab. Nothing retries by itself: GitHub sends an e-mail about a failed run, and running it again is safe.

- **An older release never replaces a newer one:** `deploy-site` refuses a lower content version, or a commit that does not descend from the deployed one.
- **Re-running an old deploy job** while a newer one is waiting can cancel the newer one. Run the newer one again.
- **Rolling back the API** to an older image works only while the image is in the registry, which always keeps the newest five and deletes others after 14 days. Otherwise rebuild that commit through the pipeline.
- **Drill:** run `deploy-site` with `fail_build`. It stops after the checks, and the live site must not change.

### Restricting the public site

The staging site is public but `noindex`; its per-deployment addresses and `/version.json` need Cloudflare Access. In an emergency, add the stable hostname to the `portfolio-site-staging` application in the dashboard. Deployments keep working, and the next `provision.sh cloudflare` run removes the restriction.

Removing content is not immediate: `pages.dev` has no purge, and edge copies can live for about seven days. That is why staging holds only synthetic content and the Owner's approved public identity.

## Admin CLI

The only way to manage the Owner's credentials. It runs from the Owner's machine and in a real terminal, never in CI or on Cloud Run:

```sh
pnpm install --frozen-lockfile && pnpm build:contracts && pnpm --filter @portfolio/api build
export ADMIN_DATABASE_URL="$(gcloud secrets versions access latest --secret=staging-admin-database-url --project="$GCP_PROJECT_ID")"
export BETTER_AUTH_SECRET="$(gcloud secrets versions access latest --secret=staging-auth-secret --project="$GCP_PROJECT_ID")"
export AUTH_ORIGIN="<STAGING_URL>"
pnpm --filter @portfolio/api admin <command>
unset ADMIN_DATABASE_URL BETTER_AUTH_SECRET AUTH_ORIGIN
```

| Command                        | What it does                                                     |
| ------------------------------ | ---------------------------------------------------------------- |
| `owner create --email <email>` | Creates the one Owner: password, authenticator, ten backup codes |
| `password set`                 | Sets a new password                                              |
| `totp enrol`                   | Replaces the authenticator and the backup codes                  |
| `backup-codes rotate`          | Replaces the backup codes                                        |
| `sessions revoke`              | Signs every session out. Also run it after a database restore    |

Every command ends all sessions. The authenticator address and the backup codes are shown once: store the codes offline, apart from the providers' recovery codes.

If the process is killed during `owner create`, run `totp enrol` to finish the enrolment. If it is killed during another command, run `sessions revoke`.

## Secret inventory and rotation

After rotating a value in Secret Manager, redeploy (a `main` run, or the deploy job again), then destroy the older versions.

| Secret                               | Stored in                                                           | Rotation                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Database passwords, API and migrator | Secret Manager `staging-database-url`; `staging` environment secret | `provision.sh neon` rotates both                                                                               |
| Neon owner password                  | Neon console, password manager                                      | In the Neon console; only `provision.sh neon` and `admin-role` ask for it                                      |
| Admin database URL                   | Secret Manager `staging-admin-database-url`, the Owner only         | `ROTATE_ADMIN_PASSWORD=1 provision.sh admin-role`                                                              |
| Auth secret                          | Secret Manager `staging-auth-secret`                                | [Below](#the-auth-secret)                                                                                      |
| Export credential, artifact key      | `deploy-site` environment secrets; only a digest reaches the API    | `tooling/site-release/provision.sh github`, then a `main` run                                                  |
| GitHub dispatch token                | Secret Manager `staging-github-dispatch-token`                      | Expires after 90 days. Create a new one, `ROTATE_GITHUB_DISPATCH_TOKEN=1 provision.sh publish`, revoke the old |
| API's Access service token           | Secret Manager `staging-site-access-client-id`, `-secret`           | Expires after a year. `ROTATE_API_SERVICE_TOKEN=1 tooling/site-release/provision.sh cloudflare`                |
| CI's Access service token            | `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`                    | Expires after a year. `ROTATE_SERVICE_TOKEN=1 tooling/site-release/provision.sh cloudflare`                    |
| Cloudflare Pages deploy token        | `CLOUDFLARE_API_TOKEN`                                              | Create a new one (Pages Edit only), store it with `gh secret set`, revoke the old                              |
| Google Cloud access for CI           | Nowhere: short-lived tokens per job                                 | Nothing to rotate                                                                                              |
| Media bucket                         | Nowhere: the API uses its own service account                       | Nothing to rotate                                                                                              |

Between an export credential's rotation and the API's next deploy, `deploy-site` fails with 401 and the site keeps serving. Run it again afterwards.

### The auth secret

```sh
openssl rand -base64 32 | gcloud secrets versions add staging-auth-secret --data-file=- --project="$GCP_PROJECT_ID"
```

Then redeploy and run `totp enrol` with the new secret. Rotation signs everyone out and makes the stored authenticator secret and the backup codes unreadable.

### The GitHub dispatch token

A fine-grained personal access token that expires after 90 days, for this repository only, with one permission: Actions, read and write. Type it only at the hidden prompt of `provision.sh publish`.

## When a secret is compromised

Rotate it at once as above, then:

| Compromised                   | What it allows                                                             | Then                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| API or migrator password      | The content database                                                       | Redeploy so running instances pick up the new one                                              |
| Admin database URL            | The sign-in tables, no content                                             | `sessions revoke`, `password set`, and review the sign-in tables                               |
| Auth secret                   | Forged sessions; with the database, the authenticator secret and codes     | `totp enrol`, and review the sessions                                                          |
| Export credential             | Reading the published content                                              | Check when `/api/export` answered 200. The logs hold no address, so they cannot show who asked |
| GitHub dispatch token         | Starting, cancelling and reading workflow runs; no code, secret or setting | Review the Actions runs. A run can deploy only what is already published                       |
| Cloudflare Pages deploy token | Replacing or deleting the public site                                      | Review the project's deployments, then run `deploy-site`                                       |
| An Access service token       | Reading `version.json`                                                     | Nothing more                                                                                   |
| Artifact key                  | A build at most a day old, for someone who can also download the artifact  | Nothing more                                                                                   |
| Google account or CI access   | The staging project                                                        | Disable the identity provider (below), then review the Cloud Run revisions and the images      |

```sh
gcloud iam workload-identity-pools providers update-oidc github-actions \
  --location=global --workload-identity-pool=github --disabled --project="$GCP_PROJECT_ID"
```

## When a migration fails

Migrations stop at the first failure, and the report names the file. Nothing is rolled back or cleaned up automatically.

- **A normal migration** was rolled back completely. Fix the cause and run it again.
- **A file that starts with `-- migrate:no-transaction`** may be half applied. Inspect the database first; for a failed index, `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;`. Undo the partial change by hand, then run it again.

Never edit or delete an applied file: the runner compares checksums and refuses to start.

## Rolling back

Prefer a fix, or reverting only the visible part. A full revert needs the content cleaned first, because older code refuses content it does not know. Always keep the migration files; what they added is harmless to older code.

### Rolling back images

An API older than Story 15.1 cannot open a draft that holds an image. Remove the images from every draft and save, or discard the changes, then revert. The bucket and `MEDIA_BUCKET` can stay. Media is never deleted by the application; if you empty the bucket by hand, delete the `media_asset` rows with it, or a repeated upload returns an image without its files.

### Rolling back featured Projects

Code older than Story 14.3 refuses a Profile with featured Projects: the export fails, and the Profile editor does not open. Remove every featured Project, publish the Profile and wait for Live, then revert; Discard is not enough. If the revert is already out, deploy the 14.3 image again by its digest, do the same, and deploy the revert again.

## Cost

Expected to be about $0 a month, inside the free tiers; 200 images add about $0.03. The Cloud Run spend cap is $5 a month and pauses the service until the next month. It is not a hard limit: enforcement lags, and outgoing traffic is not fully covered, so a bad month could cost about $10 to $15. The budgets only send alerts. Neon stops when its free allowance is used up, which costs availability, not money.

After a quiet period the first request takes a few seconds, because Cloud Run and Neon both start from zero.
