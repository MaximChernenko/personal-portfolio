# Operations

How to run staging: what only a person can do, and what to do when something goes wrong. The scripts and workflows document themselves; this file holds the rest. What has been verified on the real environment is in [staging-checklist.md](staging-checklist.md). There is no production environment yet.

## Provisioning

Two idempotent scripts, run by the Owner and never by CI. Their header comments list every step, variable and side effect.

- [`tooling/staging/provision.sh`](../tooling/staging/provision.sh): Google Cloud, Neon and the `staging` environment on GitHub.
- [`tooling/site-release/provision.sh`](../tooling/site-release/provision.sh): Cloudflare Pages, Cloudflare Access and the two `deploy-site` environments.

They need `gcloud` and `gh` signed in as the Owner, with `GCP_PROJECT_ID` and `GITHUB_REPOSITORY` set. For a new environment:

1. Create the Google Cloud project with billing and the Neon project (PostgreSQL 18, `aws-eu-central-1`), and turn on MFA for both accounts.
2. Run `tooling/staging/provision.sh` with `gcp`, `neon`, `probe`, `github`, `auth`, `admin-role`, `publish`, `media` and `backup-role`, in this order. After `gcp`, set the Cloud Run spend cap ($5 a month) in the console: `gcloud` cannot. Before `publish`, create the [dispatch token](#the-github-dispatch-token).
3. In the Cloudflare dashboard, create a short-lived provisioning token (Pages Edit, Access: Apps and Policies Edit, Access: Service Tokens Edit) and the CI deploy token (Pages Edit only).
4. Run `tooling/site-release/provision.sh` with `github`, then `cloudflare`, then revoke the provisioning token.
5. Store the deploy token: `gh secret set CLOUDFLARE_API_TOKEN --env staging-site-deploy`.
6. Merge to `main`, watch the staging jobs and record the result in the checklist.
7. [Set up backups](#setting-up-backups).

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

### When the images stop a deployment

The build downloads every image the published content shows, through the API. If it cannot get one, it fails before the upload and the old site keeps serving. An image is never left out. The step "Fetch the images" gives the reason, without naming the image:

| Reason                                       | What to do                                                                                                                                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `404: it is no longer in the published …`    | A newer Publish withdrew it. That Publish has its own run: wait for it. If the CMS shows "Not yet deployed", press [Rebuild site]                                                              |
| `answered 502`, after three tries            | Look for `media object missing` in the API's log: it names the asset. [Recover the image](#recovering-images), then [Rebuild site]. Without that line, the bucket did not answer: run it again |
| `answered 401`                               | The export credential of the build and the API differ: see [the inventory](#secret-inventory-and-rotation)                                                                                     |
| `could not be downloaded`, `arrived damaged` | A passing network fault: run it again                                                                                                                                                          |

A later step can also refuse the release: "Verify gates" names Cloudflare Pages' limits of 20,000 files and 25 MiB per file. An image takes at most five files.

### CI's deploy permission

`gha-deploy`, the account the "Staging deploy" job uses, reaches three things and holds no role on the project:

| Resource                                     | Role                     |
| -------------------------------------------- | ------------------------ |
| Cloud Run service `portfolio-api-staging`    | Cloud Run Developer      |
| Service account `api-staging`                | Service Account User     |
| Registry repository `portfolio` (API images) | Artifact Registry Reader |

Until Story 11.7 it was Cloud Run Developer on the whole project. That role can also run any Cloud Run job with changed settings, and so could read the backup job's secrets. `provision.sh deploy-access` grants the role on the service, then removes it from the project. It can be repeated. `provision.sh backup` refuses to run while a CI account or the API holds any role on the project.

To prove it, wait 10 minutes (Google needs 2 to 7, sometimes more, and until then the old permission may still answer), then run the last successful staging deployment again. While `main` has not moved, it deploys the same image:

```sh
gh run list --workflow=ci.yml --branch=main --limit=1
gh run rerun --job "$(gh run view <run id> --json jobs --jq '.jobs[] | select(.name == "Staging deploy") | .databaseId')"
```

If "Staging deploy" fails with `Permission 'run.…' denied` or `PERMISSION_DENIED`, the old revision keeps serving, and a migration that already ran is compatible with it:

1. Wait 10 minutes and run only the failed job again. Then run `provision.sh deploy-access` again and repeat.
2. If a deployment cannot wait, do it as the Owner. The image is in the summary of the "Staging image" job ("Pushed …"). This is enough unless the commit also changed the settings in the deploy step of `ci.yml`; then use that whole command. Afterwards start `deploy-site` from the Actions tab.

   ```sh
   gcloud run services update portfolio-api-staging --image=<image@sha256:…> \
     --update-env-vars=API_COMMIT_SHA=<commit> --region=europe-west3 --project="$GCP_PROJECT_ID"
   ```

3. Only while the backup job does not exist yet, the old permission can come back for as long as the cause is unknown:

   ```sh
   gcloud projects add-iam-policy-binding "$GCP_PROJECT_ID" --role=roles/run.developer --condition=None \
     --member="serviceAccount:gha-deploy@$GCP_PROJECT_ID.iam.gserviceaccount.com"
   ```

   Once the job exists, never do this: use step 2, and grant the permission the error names on the service.

### Restricting the public site

The staging site is public but `noindex`; its per-deployment addresses and `/version.json` need Cloudflare Access. In an emergency, add the stable hostname to the `portfolio-site-staging` application in the dashboard. Deployments keep working, and the next `provision.sh cloudflare` run removes the restriction.

### Search engines and link previews

Two variables decide what a site tells search engines. Neither needs a code change.

| Variable         | Where                                            | Meaning                                                                                                 |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `SITE_ORIGIN`    | The environment of the site's build job          | The site's own address, `https://…` without a trailing slash. Used in every canonical link and preview. |
| `SITE_INDEXABLE` | Nowhere yet; in production, from Launch sign-off | `true` lets search engines list the site. Absent, every page says `noindex` and the sitemap is empty.   |

- **Staging is never indexable.** Its build job has only `SITE_ORIGIN`, which `provision.sh cloudflare` sets, and the release refuses an indexable build for staging.
- **Production starts as `noindex`** and can be filled and checked like that. Only you turn indexing on, at Launch sign-off (20.2): set the switch, then rebuild the site. To turn it off, remove the switch and rebuild.
- **A wrong value stops the deployment**, and the site keeps serving. The log says which setting is wrong, or only that the build failed: then check both variables.
- **Link previews** (`og.png` beside each page) are drawn during the build. Emoji are left out of the card and an arrow like → becomes ›; the page itself keeps the title as you wrote it. A title in a script other than Latin and Cyrillic gets a neutral card with the word "Portfolio".
- **Messengers, LinkedIn and search engines keep their own copy** of a title, description and image. A removal on our side does not reach it.
- **An old preview in Telegram** (no image, an old title or description) is usually such a copy. Open the page to see that it is right, then send its link to Telegram's [@WebpageBot](https://t.me/WebpageBot), which refreshes the copy, and share it again. To see at once whether the cache is to blame, add `?v=2` to the link: Telegram takes it for a new one. Messages already sent can keep the old preview.

### Withdrawn content

Text and images that you remove and publish again without are not gone at once:

- They stay public until the next **successful** deployment. If that deployment fails, or a build that was already running deploys them once more, they stay until one succeeds. Check that the CMS shows Live.
- After it, edge copies can live for about seven days: `pages.dev` has no purge.
- Older deployments still hold them, behind Cloudflare Access, until the end of the next successful `deploy-site` run, which deletes them.

Two manual actions can bring them back. Never promote an older deployment in Cloudflare's dashboard after a removal: revert the commit instead, which rebuilds from the current content. After restoring an older database, review the content before you press [Rebuild site] ([After every restore](#after-every-restore)).

That is why staging holds only synthetic content and the Owner's approved public identity. Its images must be synthetic or disposable.

**Unpublish** withdraws a whole Project in the CMS. The site is deployed without it, which takes about four minutes, and then the API asks every public address of the Project from outside. Only that check makes the CMS say "Removed — verified".

- **Keep the Projects list or the editor open in the foreground until then.** The check runs only while one of them is. With the CMS closed, in a background tab or on another page nothing is checked, and no e-mail tells you: open the Projects list and look for "Removal requested" or "Removal failed". A failed deployment still sends GitHub's e-mail.
- **"Removal failed" with old copies from the cache** is likely when somebody opened the page shortly before. [Rebuild site] does not clear them. Press [Check again] later, or follow the takedown below if it cannot wait.
- **"No clear answer"** (an error 500, no answer, Cloudflare Access): press [Check again]. While the site is restricted with Access, no removal can be verified.
- **What "verified" means.** Every address answered 404, twice, asked from one place (staging: Frankfurt), at that time. Cloudflare caches per location, so somebody elsewhere, or you after looking at the page, can still get an old copy for up to about seven days. Browsers, search engines and archives are not covered.
- A Project can be deleted only once its removal is verified. After a database restore, an earlier verification counts no more: press [Rebuild site], and the check runs again.

### Emergency takedown

For content that must stop being public now. Story 19.3 completes and rehearses this procedure; until then it is **not verified** that it reaches copies already in Cloudflare's edge cache.

1. [Restrict the whole public site](#restricting-the-public-site) with Cloudflare Access.
2. Unpublish the Project, or remove the content and publish again. If the CMS cannot be used, leave the restriction on and repair that first.
3. Press [Rebuild site] if the CMS offers it, and wait until the `deploy-site` run succeeds: it also deletes the older deployments.
4. In a private window, open each address that held the content, both languages, its ADR pages and its images. Only a 404 or the Access login counts, never an error 500. Repeat from another network.
5. Remove the restriction only when no copy can be left: about seven days after the deployment, or when every address answers 404 without it. Then press [Check again] in the CMS.

### NDA-sensitive content

- **Real Commercial content must not be published before Story 19.3's removal drill passes.** This is an Owner operational rule, not an enforced technical restriction: no code checks it, and there is no environment switch. Until then, publish invented Commercial content only. On staging, that is the rule for good.
- Confidential source material (code, internal documents, restricted screenshots, names or metrics without permission) is never published. The checklist does not make it publishable.

**"The CMS cannot verify the NDA status of this item."** Publish is refused, and the checklist cannot help. If the unverifiable version is live, the export also fails with `nda_snapshot_sensitive`, `nda_effective_sensitive`, `invalid_source` or `unsupported_schema_version` in the API's log, with the item and revision ids. Nothing deploys and the old site keeps serving. The application never writes such a version, so something else changed the database, or the API is older than its data.

1. If the API was rolled back, roll forward ([Rolling back NDA approvals](#rolling-back-nda-approvals)).
2. Otherwise find what wrote to the database, then [restore](#backup-and-restore) to a point before it.
3. Never add a row to `nda_confirmation` or change a revision by hand: that would record a review nobody did.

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

| Command                               | What it does                                                     |
| ------------------------------------- | ---------------------------------------------------------------- |
| `owner create --email <email>`        | Creates the one Owner: password, authenticator, ten backup codes |
| `password set`                        | Sets a new password                                              |
| `totp enrol`                          | Replaces the authenticator and the backup codes                  |
| `backup-codes rotate`                 | Replaces the backup codes                                        |
| `sessions revoke`                     | Signs every session out                                          |
| `post-restore --deployed-version <N>` | Needed [after every database restore](#after-every-restore)      |

Every command ends all sessions. The authenticator address and the backup codes are shown once: store the codes offline, apart from the providers' recovery codes.

If the process is killed during `owner create`, run `totp enrol` to finish the enrolment. If it is killed during another command, run `sessions revoke`.

## Secret inventory and rotation

After rotating a value in Secret Manager, redeploy (a `main` run, or the deploy job again), then destroy the older versions.

| Secret                               | Stored in                                                              | Rotation                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Database passwords, API and migrator | Secret Manager `staging-database-url`; `staging` environment secret    | `provision.sh neon` rotates both                                                                               |
| Neon owner password                  | Neon console, password manager                                         | In the Neon console; `provision.sh` with `neon`, `admin-role` and `backup-role`, and a recovery, ask for it    |
| Admin database URL                   | Secret Manager `staging-admin-database-url`, the Owner only            | `ROTATE_ADMIN_PASSWORD=1 provision.sh admin-role`                                                              |
| Auth secret                          | Secret Manager `staging-auth-secret`                                   | [Below](#the-auth-secret)                                                                                      |
| Export credential, artifact key      | `deploy-site` environment secrets; only a digest reaches the API       | `tooling/site-release/provision.sh github`, then a `main` run                                                  |
| GitHub dispatch token                | Secret Manager `staging-github-dispatch-token`                         | Expires after 90 days. Create a new one, `ROTATE_GITHUB_DISPATCH_TOKEN=1 provision.sh publish`, revoke the old |
| API's Access service token           | Secret Manager `staging-site-access-client-id`, `-secret`              | Expires after a year. `ROTATE_API_SERVICE_TOKEN=1 tooling/site-release/provision.sh cloudflare`                |
| CI's Access service token            | `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`                       | Expires after a year. `ROTATE_SERVICE_TOKEN=1 tooling/site-release/provision.sh cloudflare`                    |
| Cloudflare Pages deploy token        | `CLOUDFLARE_API_TOKEN`                                                 | Create a new one (Pages Edit only), store it with `gh secret set`, revoke the old                              |
| Backup job's database password       | Secret Manager `staging-backup-database-password`                      | `ROTATE_BACKUP_PASSWORD=1 provision.sh backup-role`; the next run reads it                                     |
| Backup job's R2 token                | Secret Manager `staging-backup-r2-access-key-id`, `-secret-access-key` | Create a new one, `ROTATE_BACKUP_R2_TOKEN=1 provision.sh backup`, revoke the old                               |
| Monitor's ping address               | Secret Manager `staging-backup-ping-url`                               | New address at the monitor, then `ROTATE_BACKUP_PING_URL=1 provision.sh backup`                                |
| Backup private key                   | The Owner's password manager and one offline copy, nowhere else        | [Change the key](#the-backup-key)                                                                              |
| Google Cloud access for CI           | Nowhere: short-lived tokens per job                                    | Nothing to rotate                                                                                              |
| Media bucket                         | Nowhere: the API uses its own service account                          | Nothing to rotate                                                                                              |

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

| Compromised                   | What it allows                                                                    | Then                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| API or migrator password      | The content database                                                              | Redeploy so running instances pick up the new one                                              |
| Backup database password      | Reading the whole database, the sign-in tables included                           | `sessions revoke`, `password set`, `totp enrol`                                                |
| Backup job's R2 token         | Reading encrypted files; deleting dumps older than 30 days; adding a false backup | Compare each backup with the [job's log](#restoring-a-backup) before using it                  |
| Backup private key            | Reading a backup, for someone who can also read the bucket                        | [The backup key](#the-backup-key)                                                              |
| Admin database URL            | The sign-in tables, no content                                                    | `sessions revoke`, `password set`, and review the sign-in tables                               |
| Auth secret                   | Forged sessions; with the database, the authenticator secret and codes            | `totp enrol`, and review the sessions                                                          |
| Export credential             | Reading the published content                                                     | Check when `/api/export` answered 200. The logs hold no address, so they cannot show who asked |
| GitHub dispatch token         | Starting, cancelling and reading workflow runs; no code, secret or setting        | Review the Actions runs. A run can deploy only what is already published                       |
| Cloudflare Pages deploy token | Replacing or deleting the public site                                             | Review the project's deployments, then run `deploy-site`                                       |
| An Access service token       | Reading `version.json`                                                            | Nothing more                                                                                   |
| Artifact key                  | A build at most a day old, for someone who can also download the artifact         | Nothing more                                                                                   |
| Google account or CI access   | The staging project                                                               | Disable the identity provider (below), then review the Cloud Run revisions and the images      |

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

Code older than Story 15.2 refuses an export with images: the site stops updating. Remove the images from every published item, publish, and wait for Live, then revert.

An API older than Story 15.1 cannot open a draft that holds an image. Remove the images from every draft and save, or discard the changes, then revert. The bucket and `MEDIA_BUCKET` can stay. Media is never deleted by the application; if you empty the bucket by hand, delete the `media_asset` rows with it, or a repeated upload returns an image without its files.

### Rolling back NDA approvals

Once an NDA-sensitive item is live, an API older than Story 16.1 refuses the whole export: no deployment succeeds, and the old site keeps serving. Roll forward instead: fix the fault on top of the current code. Never relabel Commercial work as Personal to make a revert possible. That would publish a false label, and the checklist asks you to confirm that every label is right.

### Rolling back featured Projects

Code older than Story 14.3 refuses a Profile with featured Projects: the export fails, and the Profile editor does not open. Remove every featured Project, publish the Profile and wait for Live, then revert; Discard is not enough. If the revert is already out, deploy the 14.3 image again by its digest, do the same, and deploy the revert again.

## Backup and restore

There are two independent copies, for two kinds of trouble:

| What happened                                           | Use                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A mistake in the content, noticed within 6 hours        | [Neon's history](#restoring-from-neon)                                           |
| Anything older, or the Neon project is lost             | [The newest complete backup](#restoring-a-backup), into a new Neon project       |
| Images are missing from the media bucket, or it is lost | The same backup, [images only](#recovering-images)                               |
| The backup bucket or its account is lost                | Nothing to restore: [set up a new bucket](#setting-up-backups) and start the job |

The job [`tooling/backup/backup.sh`](../tooling/backup/backup.sh) runs on Cloud Run every 12 hours. It dumps the database, proves that the dump restores, and stores it with every image, encrypted, in a Cloudflare R2 bucket that belongs to a separate account. `complete.json` is written last: a folder without it is an incomplete backup, and `restore.sh` refuses it. The database dump leaves out sessions, pending sign-ins, rate limits and used authenticator codes.

The targets are at most 24 hours of lost data and a restore within 24 hours. They are targets, not guarantees. Lost data is counted from the start of the last complete backup.

| In the bucket                  | Cannot be deleted or replaced | Deleted automatically |
| ------------------------------ | ----------------------------- | --------------------- |
| `db/`: dumps and their markers | For 30 days                   | After 90 days         |
| `media/`: images               | Ever                          | Never                 |

From day 31 to 90 a dump still exists, but the job's token could delete it.

### When the monitor sends an e-mail

It means 15 hours without a success. About 9 hours are left before the 24-hour target is missed.

1. Find the failed step:

   ```sh
   gcloud logging read 'jsonPayload.event:"backup."' --project="$GCP_PROJECT_ID" --freshness=2d \
     --bucket=portfolio-backup-staging --location=europe-west3 --view=_AllLogs \
     --format='table(timestamp,jsonPayload.run_id,jsonPayload.event,jsonPayload.step,jsonPayload.reason,jsonPayload.http_status,jsonPayload.exit_code)'
   ```

2. If the last run ended with `backup.complete` and `backup.ping_failed`, the backup exists and only the ping was lost. No lines at all means that the job did not start: look at the schedule in Cloud Scheduler.
3. Otherwise fix the cause, start the job by hand, and check that `backup.complete` appears:

   ```sh
   gcloud run jobs execute portfolio-backup-staging --project="$GCP_PROJECT_ID" --region=europe-west3 --wait
   ```

| Step                      | Usual cause                                                                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configuration`           | A missing setting, or no public key in the image: run `provision.sh backup` again                                                                                            |
| `connect`                 | Neon is down or out of its free allowance, or the password changed: `ROTATE_BACKUP_PASSWORD=1 provision.sh backup-role`                                                      |
| `dump`                    | A migration held a lock, or a table the backup role cannot read. Start the job again first                                                                                   |
| `scratch_restore`         | The dump is damaged, a migration renamed one of the tables that are left out, or Neon added something of its own to the database that does not restore elsewhere             |
| `upload_dump`, `complete` | HTTP 401 or 403: the R2 token was revoked or changed, or the endpoint is not the one of the bucket's jurisdiction. 409: the object exists and is locked; start the job again |
| `upload_images`           | `image_missing_or_damaged`: the media bucket lost an image. [Put it back](#recovering-images), or undelete it within 7 days                                                  |
| `verify`                  | The bucket does not hold everything: read the lines before it                                                                                                                |

After 24 hours the target is missed, and only Neon's 6 hours cover newer changes: avoid larger edits until a run completes. After 30 days no dump is protected from deletion any more. After 90 days none is left; the images stay.

A database migration can fail while a backup is reading, because both need the same locks. Run the failed job again.

### Closing the API

Before any restore into the staging database, and until `post-restore` has finished:

1. Check that no `deploy-site` or `main` run is active, and do not merge: `gh run list --limit 5`.
2. Close the API: `gcloud run services update portfolio-api-staging --ingress=internal --region=europe-west3 --project="$GCP_PROJECT_ID"`. The public site keeps serving.

### After every restore

1. [Bring the schema up to date](#bringing-the-schema-up-to-date).
2. Find the deployed content version N: the line "Export: … content version N" in the last successful `deploy-site` run.
3. Run `post-restore --deployed-version N` with the [admin CLI](#admin-cli). It ends every session, makes every open editor tab stale, and raises the content version above both the restored one and N. It can be repeated.
4. Open the API again, with `--ingress=all` in the command above.
5. Sign in and review the content: whatever was published or withdrawn after the restore point is not in it. **Check NDA-sensitive items first:** a restore can bring back an approved version you have since withdrawn, and its approval is still valid, so nothing would stop it. Nothing rebuilds by itself. When it is right, press [Rebuild site].

An NDA approval returns with the version it belongs to and needs no new review. A backup from before migration `0015` holds no NDA-sensitive version, so its empty approval table is right. If an approval is missing after all, the export refuses and the old site keeps serving.

If N was too low, `deploy-site` refuses the build and the old site keeps serving. Run `post-restore` again with the right number.

#### Bringing the schema up to date

A restored database has the schema of its time, and the current API needs the current one. Run this after every restore, from an up-to-date `main`; when nothing is missing it says "nothing to apply". It sets a password that only this shell knows, migrates, and the last command replaces the password again.

```sh
pnpm install --frozen-lockfile && pnpm build:contracts && pnpm --filter @portfolio/api build
read -rs PGPASSWORD   # of neondb_owner
export PGPASSWORD PORTFOLIO_MIGRATOR_PASSWORD="$(openssl rand -hex 32)" PORTFOLIO_API_PASSWORD="$(openssl rand -hex 32)"
docker run --rm -i -e PGPASSWORD -e PORTFOLIO_MIGRATOR_PASSWORD -e PORTFOLIO_API_PASSWORD \
  portfolio-backup:local psql -X -f - <tooling/staging/neon-roles.sql \
  "host=$NEON_DIRECT_HOST user=neondb_owner dbname=neondb sslmode=verify-full sslrootcert=system"
MIGRATION_DATABASE_URL="postgresql://portfolio_migrator:$PORTFOLIO_MIGRATOR_PASSWORD@$NEON_DIRECT_HOST/portfolio?sslmode=verify-full" \
  pnpm --filter @portfolio/api migrate
unset PGPASSWORD PORTFOLIO_MIGRATOR_PASSWORD PORTFOLIO_API_PASSWORD
tooling/staging/provision.sh neon
```

The API has a new password now, so start a revision that reads it:

```sh
gcloud run services update portfolio-api-staging --revision-suffix="restored-$(date +%s)" --region=europe-west3 --project="$GCP_PROJECT_ID"
```

### Restoring from Neon

The Free plan keeps 6 hours of history.

1. In the Neon console, create a branch from a time before the mistake, and check its content there. The current database is untouched.
2. [Close the API](#closing-the-api).
3. Restore the main branch to that time in the console. Neon keeps the state before it as another branch.
4. [After every restore](#after-every-restore). Delete the extra branches once the content is right.

### Restoring a backup

You need Docker, this repository, a read-only R2 token ("Object Read only", this bucket) and the age private key.

```sh
docker build -t portfolio-backup:local tooling/backup
export BACKUP_REMOTE=r2:portfolio-backup-staging
export RCLONE_CONFIG_R2_ENDPOINT=https://<account id>.eu.r2.cloudflarestorage.com
restore() { docker run --rm -it -e BACKUP_REMOTE -e RCLONE_CONFIG_R2_ENDPOINT -e RCLONE_CONFIG_GCS_ACCESS_TOKEN portfolio-backup:local /opt/backup/restore.sh "$@"; }
restore list
```

Then find what the job logged about the backup you chose:

```sh
gcloud logging read 'jsonPayload.event="backup.complete"' --project="$GCP_PROJECT_ID" --freshness=90d \
  --bucket=portfolio-backup-staging --location=europe-west3 --view=_AllLogs \
  --format='table(jsonPayload.backup,jsonPayload.run_id,jsonPayload.marker_sha256)'
```

Pass that SHA-256 as `--job-sha256`. It proves that the job wrote this backup, and not someone who holds its R2 token. If Google Cloud and its logs are lost, the comparison is not possible: pass `--job-sha256 lost`, and check the content with more care.

To recover into a new Neon project:

1. [Close the API](#closing-the-api), if it still exists.
2. Create the Neon project (PostgreSQL 18, `aws-eu-central-1`), set `NEON_DIRECT_HOST` to its direct host, and run `provision.sh` with `neon`, `admin-role` and `backup-role`. They create the four roles and the empty database, and store the new passwords. This must come first: a dump holds the permissions, but neither the roles nor the settings of the database itself.
3. Restore. It asks for the R2 token, the password of `neondb_owner` and the age key, checks the whole backup, and only then writes:

   ```sh
   restore restore <backup> --job-sha256 <sha256> --recover-database "$NEON_DIRECT_HOST"
   ```

4. [After every restore](#after-every-restore).
5. Run `provision.sh backup` again, so that the job reads the new database, and start it once.

The restore refuses a database that already holds tables, and rolls back completely if loading fails. The decrypted dump and images are deleted when it ends.

### Recovering images

With the settings and the `restore` helper of [Restoring a backup](#restoring-a-backup). The images go only where they are missing. An image that exists with other bytes stops the copy; nothing is replaced.

```sh
export RCLONE_CONFIG_GCS_ACCESS_TOKEN="$(gcloud auth print-access-token)"
restore restore <backup> --job-sha256 <sha256> --media-only --recover-media "gcs:<media bucket>"
unset RCLONE_CONFIG_GCS_ACCESS_TOKEN
```

For a lost bucket, run `provision.sh media` first. An image deleted by hand in the last 7 days can also be undeleted in the Google Cloud console.

### Rehearsal

Restores the newest backup into a throwaway PostgreSQL on this computer. It uses the read-only R2 token and no credential of the staging database or media bucket. Record the time in the [checklist](staging-checklist.md).

```sh
docker run -d --rm --name portfolio-rehearsal -p 127.0.0.1:55432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42
sleep 10
for script in neon-roles neon-admin-role neon-backup-role; do
  docker exec -i -e PORTFOLIO_MIGRATOR_PASSWORD=x -e PORTFOLIO_API_PASSWORD=x \
    -e PORTFOLIO_ADMIN_PASSWORD=x -e PORTFOLIO_ADMIN_ROTATE=off \
    -e PORTFOLIO_BACKUP_PASSWORD=x -e PORTFOLIO_BACKUP_ROTATE=off \
    portfolio-rehearsal psql -h 127.0.0.1 -U postgres -X -f - <"tooling/staging/$script.sql"
done
docker run --rm -it --network container:portfolio-rehearsal -e BACKUP_REMOTE -e RCLONE_CONFIG_R2_ENDPOINT \
  portfolio-backup:local /opt/backup/restore.sh restore <backup> --job-sha256 <sha256>
```

Then try `post-restore` on it, with throwaway settings instead of the staging ones: `ADMIN_DATABASE_URL=postgres://portfolio_admin@127.0.0.1:55432/portfolio`, `BETTER_AUTH_SECRET="$(openssl rand -base64 32)"` and `AUTH_ORIGIN=http://localhost`. At the end, `docker stop portfolio-rehearsal` deletes the restored database.

[`tooling/backup/test-local.sh`](../tooling/backup/test-local.sh) rehearses everything with synthetic content and no cloud access, failures included. Run it after changing the backup scripts, the role scripts or a migration.

### Setting up backups

Once per environment, after `provision.sh media`:

1. **The key.** Build the image, `docker build -t portfolio-backup:local tooling/backup`, then see [The backup key](#the-backup-key). Commit the public key in `tooling/backup/recipient.txt`.
2. **The account.** Create a Cloudflare account used only for backups, with its own e-mail and password login and MFA: not the account that hosts the site, and not a Google sign-in, so that losing either leaves the backups reachable. Store its recovery codes offline.
3. **The bucket.** In R2, create `portfolio-backup-staging`: Standard storage, no public access. Staging's is in the EU jurisdiction. The jurisdiction decides the address and cannot be changed later: `https://<account id>.eu.r2.cloudflarestorage.com` for the EU, without `.eu` for a bucket with only a location hint. The wrong one answers 403 `AccessDenied`, although the token is right. In its settings:

   | Section                | Rule name  | Prefix   | Setting                      |
   | ---------------------- | ---------- | -------- | ---------------------------- |
   | Bucket lock rules      | `dumps`    | `db/`    | Retain for 30 days           |
   | Bucket lock rules      | `images`   | `media/` | Retain indefinitely          |
   | Object lifecycle rules | `dumps-90` | `db/`    | Delete objects after 90 days |

   Set the lock before the first run. Keep the default rule that ends unfinished uploads.

   For another name, pass `BACKUP_R2_BUCKET=<name>` to every `provision.sh backup`, also later: without it the job goes back to the default.

4. **The tokens.** R2, API Tokens, Manage, Create Account API token, limited to this bucket: one with "Object Read & Write" for the job. Make the "Object Read only" one when you restore, and revoke it afterwards.
5. **The monitor.** Create a check at an external monitor such as healthchecks.io: expected every 12 hours, with 3 hours of grace, e-mail to the Owner. Its address is a secret: whoever has it can hide a missing backup.
6. **The role.** `provision.sh backup-role`, before the first `main` run that contains migration `0014`: the migration fails without the role.
7. **CI's access.** `provision.sh deploy-access`, once, and [prove a deployment](#cis-deploy-permission) before you go on.
8. **The job.** After the `main` run with `0014`, `BACKUP_R2_ENDPOINT=https://<account id>.eu.r2.cloudflarestorage.com provision.sh backup`. It asks for the token and the monitor's address at hidden prompts. Then start the first run with the command it prints.
9. **The lock.** Prove it with the job's own token, with `BACKUP_REMOTE` and `RCLONE_CONFIG_R2_ENDPOINT` set as in [Restoring a backup](#restoring-a-backup):

   ```sh
   docker run --rm -it -e BACKUP_REMOTE -e RCLONE_CONFIG_R2_ENDPOINT portfolio-backup:local bash
   # In the container; both values are hidden while you type.
   read -rs RCLONE_CONFIG_R2_ACCESS_KEY_ID; read -rs RCLONE_CONFIG_R2_SECRET_ACCESS_KEY
   export RCLONE_CONFIG_R2_ACCESS_KEY_ID RCLONE_CONFIG_R2_SECRET_ACCESS_KEY
   marker="$BACKUP_REMOTE/db/<backup>/complete.json"
   rclone --config "" --retries 1 deletefile "$marker"
   echo x | rclone --config "" --retries 1 rcat "$marker"
   printf 'user = "%s:%s"\n' "$RCLONE_CONFIG_R2_ACCESS_KEY_ID" "$RCLONE_CONFIG_R2_SECRET_ACCESS_KEY" |
     curl --config - --aws-sigv4 aws:amz:auto:s3 --request DELETE --output /dev/null --silent \
       --write-out '%{http_code}\n' "$RCLONE_CONFIG_R2_ENDPOINT/${BACKUP_REMOTE#r2:}?lifecycle"
   ```

   Expected: 409 twice (`ObjectLockedByBucketPolicy`), then 403. If the last answers 204, the token is too strong: revoke it, and set the lifecycle rule again.

### The backup key

```sh
docker run --rm portfolio-backup:local age-keygen
```

Run it in your own terminal, never through an assistant or a CI job. Store the line `AGE-SECRET-KEY-1…` in the password manager and in one independent offline copy, then clear the terminal. Only the public key, `age1…`, goes into the repository. The private key is never stored in Google Cloud, Cloudflare or GitHub.

To change the key, replace the line in `recipient.txt`, run `provision.sh backup`, start the job and commit the file. The first run stores every image again under the new key. Keep the old private key for as long as you may need an older backup: 90 days.

- **Lost:** every existing backup is unreadable, and the live data is untouched. Change the key at once.
- **Compromised:** whoever has it still needs to read the bucket. Replace the job's R2 token, revoke every other token, and change the key. The older backups stay readable with the old key, so if the bucket itself may have been read, treat their content as disclosed: `password set`, `totp enrol`.

### When a provider is lost

| Lost                    | Still there                 | Recreate, in this order                                                                                                                                                                                                                                                                                                                                             |
| ----------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Neon                    | Everything else             | [A new project from the newest backup](#restoring-a-backup)                                                                                                                                                                                                                                                                                                         |
| Google Cloud            | Neon, the site, the backups | Project with billing and spend cap; `provision.sh` in the order of [Provisioning](#provisioning), with `ROTATE_ADMIN_PASSWORD=1` and `ROTATE_BACKUP_PASSWORD=1`, because Neon still has both roles and the passwords are gone; the images, [from the backup](#recovering-images); a `main` run; `totp enrol`, because the auth secret is new; `provision.sh backup` |
| Cloudflare, the site    | Everything else             | The account and its tokens, then `tooling/site-release/provision.sh`, then `deploy-site`                                                                                                                                                                                                                                                                            |
| Cloudflare, the backups | All live data               | [Setting up backups](#setting-up-backups) in a new account, from step 2, with `ROTATE_BACKUP_R2_TOKEN=1` for `provision.sh backup`, which otherwise keeps the old token                                                                                                                                                                                             |
| GitHub                  | Everything that runs        | The repository from a clone; both `provision.sh github`; `provision.sh neon`, whose migration address GitHub held; a new dispatch token                                                                                                                                                                                                                             |

Without Neon and Google Cloud together: first Google Cloud, then Neon, then the restore with both `--recover-database` and `--recover-media` (set the token as in [Recovering images](#recovering-images)). If it stops while copying images, the database is already restored: repeat it with `--media-only`, without `--recover-database`.

What a new environment needs, by name and never by value:

| Kind                                      | What                                                                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Recreated by the scripts                  | Cloud Run service, registries, media bucket, service accounts, backup job, schedule and log bucket; database and its four roles; GitHub environments; Pages project and Access rules |
| Made by hand first                        | Google Cloud project, billing and spend cap; Neon project; backup account, bucket, lock and lifecycle; monitor check                                                                 |
| Kept by the Owner, cannot be issued again | The age private key                                                                                                                                                                  |
| Kept by the Owner                         | The logins of every provider with their MFA recovery codes; a clone of the repository                                                                                                |
| Issued again by the scripts               | Database passwords; auth secret, then `totp enrol`; export credential and artifact key; Access service tokens                                                                        |
| Issued again by hand                      | GitHub dispatch token, Pages deploy token, the job's R2 token, the monitor's address                                                                                                 |

### What the backups do not promise

- The marker proves that a backup is complete and undamaged. It is not a signature: only the comparison with the job's log shows who wrote it.
- The administrator of the backup account can lift a lock. That is also the way to remove an image for legal or NDA reasons: delete it there as well as in the media bucket.

## Cost

Expected to be about $0 a month, inside the free tiers; 200 images add about $0.03. Backups stay inside them too: about two short job runs a day, and less than R2's free 10 GB. Every site build downloads every published image from Cloud Run, at $0.12 per GiB (Frankfurt, read 2026-12-23): 50 images of about 1 MB each and 100 builds a month are about 5 GB, or $0.60. Look again above 20 GB a month. The backup images in the registry are not cleaned up; delete old ones by hand if it grows. The Cloud Run spend cap is $5 a month and pauses the service until the next month. It is not a hard limit: enforcement lags, and outgoing traffic is not fully covered, so a bad month could cost about $10 to $15. The budgets only send alerts. Neon stops when its free allowance is used up, which costs availability, not money.

After a quiet period the first request takes a few seconds, because Cloud Run and Neon both start from zero.
