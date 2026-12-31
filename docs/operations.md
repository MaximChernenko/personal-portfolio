# Operations

How to run production: what only a person can do, and what to do when something goes wrong. The scripts and workflows document themselves; this file holds the rest. What has been verified on real infrastructure is in [staging-checklist.md](staging-checklist.md).

Production is the only environment. It has been live since 2026-12-27 and open to search engines since Launch on 2026-12-31. Staging was removed on 2026-12-29 (Story 19.4).

Every resource is named after its environment, `<env>` below. The commands read it from the shell, together with the Google Cloud project. Set both first. `gcloud` has no default project, so a command that names none stops:

```sh
export PROVISION_ENVIRONMENT=production   # there is no default
export GCP_PROJECT_ID=personal-portfolio-prod-4827
```

**The CMS has one address:** `PRODUCTION_URL`, a variable of the environment on GitHub.

```sh
gh variable get PRODUCTION_URL --env production
```

Cloud Run also answers at a second address with the project's number in it, and prints that one after a deployment. Do not use it: sign-in works only at the first, which is the API's `AUTH_ORIGIN`.

## What exists

Everything there is, by account. Anything else named after this project, or after staging, is a leftover.

| Account                      | What                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Cloud                 | Project `personal-portfolio-prod-4827`: the API, the backup job and its schedule, two registries, the media bucket, ten secrets, the uptime check with its alert. The budgets `portfolio-production` and `portfolio-production-cloud-run-cap`                                                                                                                        |
| Neon                         | Project `personal-portfolio-production`                                                                                                                                                                                                                                                                                                                              |
| Cloudflare, the site         | The domain with its zone. Pages project `portfolio-site-production`. Access applications `portfolio-site-production`, `portfolio-site-production-version` and, until the drill's restrictions end, `portfolio-withdrawn-content`. Service tokens `deploy-site-production-version-reader` and `api-production-version-reader`. API tokens for Pages and for the purge |
| Cloudflare, the backups      | Bucket `portfolio-backup-production` with two locks and a lifecycle rule. The job's token                                                                                                                                                                                                                                                                            |
| GitHub                       | Environments `production`, `production-site-build` and `production-site-deploy`, the repository's `GCP_*` variables and `PRODUCTION_ENABLED`, the rules of `main`, one dispatch token                                                                                                                                                                                |
| Healthchecks                 | One check, for the backups                                                                                                                                                                                                                                                                                                                                           |
| The Owner's password manager | The backup private key, also in one offline copy; the logins with their recovery codes                                                                                                                                                                                                                                                                               |

**A temporary second environment** is possible: both scripts take `PROVISION_ENVIRONMENT=staging`, with a Google Cloud and a Neon project of its own. Its jobs in `ci.yml` and its option in `deploy-site.yml` left with pull request 93 and have to come back from the Git history first. Its backups would be encrypted to the same key, and it may hold only synthetic content and what the Owner approved as public (FR-42). Never run a `main` run from before that pull request again: GitHub would make staging's environments again, empty.

## Provisioning

Two idempotent scripts, run by the Owner and never by CI. Their header comments list every step, variable and side effect. Both stop when the project or the Pages project is the other environment's.

- [`tooling/staging/provision.sh`](../tooling/staging/provision.sh): Google Cloud, Neon and the environment on GitHub. Its folder's name is older than production; applied migrations name it, so it stays.
- [`tooling/site-release/provision.sh`](../tooling/site-release/provision.sh): Cloudflare Pages, Cloudflare Access, the two `deploy-site` environments and, for production, the domain.

They need `gcloud` and `gh` signed in as the Owner, with `PROVISION_ENVIRONMENT`, `GCP_PROJECT_ID` and `GITHUB_REPOSITORY` set. For a new environment:

1. Create the Google Cloud project with billing and the Neon project (PostgreSQL 18, `aws-eu-central-1`), and turn on MFA for both accounts.
2. Run `tooling/staging/provision.sh` with `gcp`, `neon`, `probe`, `github`, `auth`, `admin-role`, `publish`, `media` and `backup-role`, in this order. After `gcp`, set the Cloud Run spend cap ($5 a month) in the console: `gcloud` cannot. Before `publish`, create the [dispatch token](#the-github-dispatch-token). Before `neon`, check `NEON_DIRECT_HOST` twice: it sets new passwords, and nothing in the address says whose database it is.
3. In the Cloudflare dashboard, create a short-lived provisioning token (Pages Edit, Access: Apps and Policies Edit, Access: Service Tokens Edit) and the CI deploy token (Pages Edit only). For production, see also [The production domain](#the-production-domain).
4. Run `tooling/site-release/provision.sh` with `github`, then `cloudflare`, then revoke the provisioning token.
5. Store the deploy token: `gh secret set CLOUDFLARE_API_TOKEN --env "$PROVISION_ENVIRONMENT-site-deploy"`. If the site's text must never contain certain names, store them as `SITE_SCAN_DENYLIST` in `<env>-site-build`, one per line. The first deployment needs at least one entry.
6. Production: go on [below](#turning-production-on).
7. [Set up backups](#setting-up-backups).

If a step stops because a role or an account it has just made "does not exist", or right after making one, wait a minute and run it again: Google needs time to register it. Stored secrets are kept.

A new database also needs `REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC` (`neon-roles.sql` does it): PostgreSQL lets every role create temporary tables by default.

### Turning production on

Everything that needs no domain comes first. Until `PRODUCTION_ENABLED` is `true`, every production job is skipped.

1. Steps 1 to 3 above for production. On GitHub, in Settings, Environments, `production`, turn off "Allow administrators to bypass configured protection rules": the script cannot, and says so as long as it is on. You are the only reviewer and may approve your own run.
2. [The production domain](#the-production-domain), then steps 4 and 5, and the [backups](#setting-up-backups) with a key of their own.
3. [Point the image job at its registry](#switching-the-image-registry).
4. `provision.sh ruleset`, which [protects `main`](#the-rules-of-main).
5. Set the repository variable, `gh variable set PRODUCTION_ENABLED --body true`, and make [the first release](#the-first-production-release).
6. Create the Owner with the [admin CLI](#admin-cli): the first release has made the tables it needs. Then finish the [backups](#setting-up-backups), whose job needs the database.
7. Before the variable stays on, test what the dispatch token can do, because GitHub does not document all of it. Call GitHub as the token, with `GH_TOKEN="$(gcloud secrets versions access latest --secret=production-github-dispatch-token --project="$GCP_PROJECT_ID")"` before each command, and record both answers in the [checklist](staging-checklist.md):
   - approve a waiting release: `gh api -X POST repos/<owner>/<repo>/actions/runs/<run id>/pending_deployments …` must be refused;
   - run a finished release again: it must wait for a new approval. If it does not, set `PRODUCTION_ENABLED` to `false`: the release job then has to refuse re-runs itself. Every recovery below also works without a re-run.
8. `SITE_DOMAIN=… ALERT_EMAIL=… provision.sh uptime`, and [prove the alert](#the-uptime-alert).

To turn production's pipeline off again, set `PRODUCTION_ENABLED` to `false`. The running API and the site stay as they are; a Publish is saved and does not reach the site.

### The first production release

It goes the way of every later one: a merged pull request, then your approval. Nothing pushes to `main` directly, and the rules of `main` stay on.

1. Merge any small pull request after setting `PRODUCTION_ENABLED`, for example the one that records the [expiry dates](#expiry-dates). A documentation change is enough: a `main` run always checks and builds everything.
2. Open the run and [approve it](#approving-a-production-release). The summary lists every migration as new. There is nothing to back up yet.
3. The run creates the schema, starts the API in place of Google's placeholder, and deploys the site.

**The site is public from this moment, with content:** a migration brings your Profile, so your name, role, introduction and contact links appear on the domain, with `noindex`. Check that text in the repository first, or restrict the site ([how](#restricting-the-public-site)) until you have edited it in the CMS.

If something fails, nothing public is lost, and every step can be repeated: see [When a production release fails](#when-a-production-release-fails). Should `provision.sh cloudflare` have ended with only the domain "still pending", go on with the release: the domain may need a deployment first. If the site's job then cannot read the domain, run `provision.sh cloudflare` again and then only that job.

### The production domain

Bought at Cloudflare Registrar in the account that hosts the site, served without `www`. By hand in the dashboard: automatic renewal, transfer lock and DNSSEC on.

Give the provisioning token also, for this zone only: Zone Read, Zone Settings Edit, DNS Edit, Single Redirect Edit and Bot Management Edit. Create the purge token with one permission, Zone, Cache Purge, for this zone; the script asks for it at a hidden prompt and refuses one that can do more. Then `SITE_DOMAIN=<domain without https://> tooling/site-release/provision.sh cloudflare`. It

- closes the project's own `pages.dev` address with Cloudflare Access, so the domain is the only public one, and leaves only `/version.json` closed on the domain;
- connects the domain, sends `www` to it, and declares that no mail comes from it (SPF, DMARC);
- turns off what would rewrite the pages: Email Address Obfuscation (on by default, it breaks the contact link), Rocket Loader, HTTPS rewrites, bot scripts and the managed `robots.txt`; and sets the browser cache to respect our headers.

It ends with "Not finished" and a list when something is left to do by hand or the domain is not active yet: do it and run the step again. It cannot turn off Web Analytics' automatic setup and only looks for it. The project's `pages.dev` address is in the dashboard and can have a suffix: names are shared by all of Cloudflare, and production's is `portfolio-site-production-2ua.pages.dev`. Every production `deploy-site` run compares the served pages with the release, so a setting that changes them later fails that run at "Check that the domain serves the release unchanged".

### Switching the image registry

The image job pushes each image once, to the registry that the repository's `GCP_*` variables name. A production release refuses an image that is not in production's own registry. For a new production project, run `provision.sh image-registry` after `gcp`: it points the variables there, and the next `main` run pushes to it. Running all jobs of the newest `main` run again is enough.

### The rules of `main`

`provision.sh ruleset` allows changes to `main` only through a pull request whose six checks passed (the ones every pull request runs), with no force push, no deletion and nobody exempt, administrators included. It asks for no approval, so one person can work with it, and a branch need not be up to date: `main` runs every check again before anything is released. A renamed check needs a change in the script and a new run of it: a test compares the names with `ci.yml`, but only you can run the script.

### Proxy trust

`TRUST_PROXY_HOPS` is measured with `provision.sh probe`, never assumed. On Cloud Run it is 1. Cloud Run passes the client's `X-Forwarded-Host` through unchanged, so product code must never use `request.host` or `request.hostname` for an origin or a security decision.

## Deployments

A push to `main` builds the API image once and runs it on a throwaway database: its migrations with the real roles, its start, the smoke checks. Only an image that passes is pushed. Production then waits for [your approval](#approving-a-production-release).

`deploy-site` also runs after a Publish, and when you rebuild the site. Nothing retries by itself: GitHub sends an e-mail about a failed run, and running it again is safe.

**To rebuild the site without publishing**, there are two ways:

- **[Rebuild site] in the CMS**, beside the status of a Project or the Profile. It is there only when something is wrong: "Not yet deployed", "Deployment failed", or a removal that is not confirmed. While the status is Live, the CMS does not show it.
- **The Actions tab in GitHub**, always: `deploy-site` > "Run workflow", branch `main`, environment `production`, the drill box left empty. Use it after a change of settings, when the CMS still says Live.

- **The site is built from the commit its API runs**, whatever `main` holds by then. So a Publish on production changes only the content and never brings merged code that you have not approved. The workflow itself still comes from `main` and has to keep working with the commit production runs.
- **An older release never replaces a newer one:** `deploy-site` refuses a lower content version, or a commit that does not descend from the deployed one.
- **Re-running an old deploy job** while a newer one is waiting can cancel the newer one. Run the newer one again.
- **After rolling back the API**, the site stops updating: `deploy-site` refuses a commit older than the deployed one until the API moves forward again.
- **Rolling back the API** to an older image works only while the image is in the registry. **Production's keeps every image:** the one that runs can be older than many that were never approved, and a restart after a rotation, a restore or a rollback needs it. Never give that registry a clean-up policy. If you ever delete images by hand, keep those of every revision that `gcloud run revisions list` shows.
- **Drill:** run `deploy-site` with `fail_build`. It stops after the checks, and the live site must not change.

### Approving a production release

Each `main` run that passed waits at "Production release". One approval covers the migration and the deployment of exactly the image that this run checked.

1. Open the run and read its summary: the image, and the list of migrations that production does not have yet. "Unknown" means that GitHub did not answer: treat it as a release with migrations.
2. **With new migrations**, make a backup first and approve only when `backup.complete` appears for it. The very first release has nothing to save.

   ```sh
   gcloud run jobs execute portfolio-backup-production --project="$GCP_PROJECT_ID" --region=europe-west3 --wait
   ```

   If the release damages data, that copy is [restored](#restoring-a-backup). A migration that rewrites existing data is first tried on a restored production backup, on your computer ([Rehearsal](#rehearsal)). Migrations only add, so the running API works before, during and after; what an older version still needs is removed in a later release.

3. Review deployments, `production`, Approve.

- **Approve the newest run.** A run that `main` has moved past changes nothing when it is approved: it ends green with the notice "Superseded".
- **The newest run says "Pending" instead of "Waiting"** when an older one still waits for you: only one release runs at a time. Reject the older one, or approve it, which does nothing. Of several pending runs GitHub keeps only the newest and cancels the others.
- **After 30 days** without an answer the job fails. Nothing is lost: the next run holds the change too.
- **No waiting run left?** After a rejected, cancelled or expired one, merge any small pull request: its run holds everything that `main` has.

### When a production release fails

A failure stops the chain, and what ran before keeps serving. Everything here goes through a pull request and your approval, or is a command you run yourself as the project's owner. No case needs a direct push, a lifted rule of `main` or an administrator's bypass.

"Run the job again" means "Re-run failed jobs" in the run. "Production release" then waits for your approval again: GitHub does not document this, but it did on 2026-12-27. The jobs after it need no approval. It works while `main` has not moved on; afterwards, merge a small pull request and approve its run instead.

| What failed                                           | What still runs                                                  | What to do                                                                                                                                                              |
| ----------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Release image"                                       | Everything                                                       | Nothing was pushed, and there is nothing to approve. Fix it in a pull request                                                                                           |
| "Production release", before "Migrate production"     | Everything                                                       | A setting or a permission: the message names it. Correct it, run the job again                                                                                          |
| "Migrate production"                                  | The old API and site                                             | [When a migration fails](#when-a-migration-fails). A lock: run the job again. An error: fix it in a pull request; until then the old API works with the schema as it is |
| "Deploy by digest" or "Verify the serving revision"   | The old API and site, with the new schema                        | Read the new revision's log in Cloud Run. A setting: correct it, run the job again. The code: a pull request                                                            |
| "Deploy site (production)"                            | The new API; the old site, if it failed before "Deploy to Pages" | Run the job again, or start `deploy-site` for production from the Actions tab                                                                                           |
| "Production smoke", or the release is green but wrong | The new API and site                                             | Go back, below, if it cannot wait. Then a pull request                                                                                                                  |

**Going back at once**, from the second release on. Migrations only add, so the previous API runs on the new schema; read [Rolling back](#rolling-back) for the content it may not understand. Every production image is kept, so the previous one is there. Find the release before the failed one, its image and commit:

```sh
gcloud run revisions list --service=portfolio-api-production --region=europe-west3 --project="$GCP_PROJECT_ID"
gcloud run revisions describe <revision> --region=europe-west3 --project="$GCP_PROJECT_ID" --format=json |
  jq -r '.spec.containers[0] | .image, (.env[] | select(.name == "API_COMMIT_SHA").value)'
```

Then start it as a new revision, with both values:

```sh
gcloud run services update portfolio-api-production --image=<image@sha256:…> \
  --update-env-vars=API_COMMIT_SHA=<commit> --region=europe-west3 --project="$GCP_PROJECT_ID"
```

Do not move the traffic to the old revision instead (`update-traffic`): the next release would start without getting any, and fail. The site stays as it is, and a Publish does not reach it until the API has moved forward again.

**Moving forward again.** `main` still holds the bad change, so fix or revert it in a pull request (`git revert`, never a reset), let the six checks pass, merge, and approve that run. The revert is a newer commit, so the site follows. If data was damaged, [restore](#backup-and-restore) the backup made before the release first.

### The uptime alert

Google's Cloud Monitoring opens the production Homepage every 5 minutes from several regions and looks for the page's own canonical link. When it fails, you get an e-mail after about 5 to 10 minutes, and another when it works again. It never calls the API. An Access restriction during a takedown raises it too: that is expected.

To prove it, change the text that the check `portfolio-production-site` expects to something the page does not contain, wait for the e-mail, and change it back. When it is real, open the site from another network, then look at Cloudflare's status page and the last `deploy-site` run.

### When the images stop a deployment

The build downloads every image the published content shows, through the API. If it cannot get one, it fails before the upload and the old site keeps serving. An image is never left out. The step "Fetch the images" gives the reason, without naming the image:

| Reason                                       | What to do                                                                                                                                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `404: it is no longer in the published …`    | A newer Publish withdrew it. That Publish has its own run: wait for it. If the CMS shows "Not yet deployed", press [Rebuild site]                                                              |
| `answered 502`, after three tries            | Look for `media object missing` in the API's log: it names the asset. [Recover the image](#recovering-images), then [Rebuild site]. Without that line, the bucket did not answer: run it again |
| `answered 401`                               | The export credential of the build and the API differ: see [the inventory](#secret-inventory-and-rotation)                                                                                     |
| `could not be downloaded`, `arrived damaged` | A passing network fault: run it again                                                                                                                                                          |

The Profile's CV comes the same way, in the same step, and the messages name "the CV". `404` then means that a newer Publish replaced or removed it, and that Publish has its own run. `arrived damaged` means that the file is not the one the export names: run it again.

A later step can also refuse the release: "Verify gates" names Cloudflare Pages' limits of 20,000 files and 25 MiB per file. An image takes at most five files. Its text scan (`SITE_SCAN_DENYLIST`) cannot read a PDF: it says so, and the CV is yours to check before you publish it.

### CI's deploy permission

`gha-deploy`, the account of the "Production release" job, reaches three things and holds no role on the project:

| Resource                                     | Role                     |
| -------------------------------------------- | ------------------------ |
| Cloud Run service `portfolio-api-<env>`      | Cloud Run Developer      |
| Service account `api-<env>`                  | Service Account User     |
| Registry repository `portfolio` (API images) | Artifact Registry Reader |

Until Story 11.7 it was Cloud Run Developer on the whole project. That role can also run any Cloud Run job with changed settings, and so could read the backup job's secrets. `provision.sh deploy-access` grants the role on the service, then removes it from the project. It can be repeated. `provision.sh backup` refuses to run while a CI account or the API holds any role on the project.

To prove it, wait 10 minutes (Google needs 2 to 7, sometimes more, and until then the old permission may still answer), then run the last successful release again and approve it. While `main` has not moved, it deploys the same image:

```sh
gh run list --workflow=ci.yml --branch=main --limit=1
gh run rerun --job "$(gh run view <run id> --json jobs --jq '.jobs[] | select(.name == "Production release") | .databaseId')"
```

If "Production release" fails with `Permission 'run.…' denied` or `PERMISSION_DENIED`, the old revision keeps serving, and a migration that already ran is compatible with it:

1. Wait 10 minutes and run only the failed job again. Then run `provision.sh deploy-access` again and repeat.
2. If a deployment cannot wait, do it as the Owner. The image is in the summary of the "Release image" job ("Pushed …"). This is enough unless the commit also changed the settings in the deploy step of `ci.yml`; then use that whole command. Afterwards start `deploy-site` from the Actions tab.

   ```sh
   gcloud run services update "portfolio-api-$PROVISION_ENVIRONMENT" --image=<image@sha256:…> \
     --update-env-vars=API_COMMIT_SHA=<commit> --region=europe-west3 --project="$GCP_PROJECT_ID"
   ```

3. Only while the backup job does not exist yet, the old permission can come back for as long as the cause is unknown:

   ```sh
   gcloud projects add-iam-policy-binding "$GCP_PROJECT_ID" --role=roles/run.developer --condition=None \
     --member="serviceAccount:gha-deploy@$GCP_PROJECT_ID.iam.gserviceaccount.com"
   ```

   Once the job exists, never do this: use step 2, and grant the permission the error names on the service.

### Restricting the public site

The site is public but `noindex`; its per-deployment addresses and `/version.json` need Cloudflare Access, and so does its whole `pages.dev` address. In an emergency, close the site with the [emergency takedown](#emergency-takedown). Deployments keep working meanwhile.

- An entry for the whole domain in the application `portfolio-site-<env>` disappears with the next `provision.sh cloudflare` run. While content is still closed, do not run it.
- The targeted entries live in an application of their own, `portfolio-withdrawn-content`, which the script does not change. While it exists, the run stops at "Read back" and says that the applications do not match the access model: that is the reason.

### Search engines and link previews

Two variables decide what a site tells search engines.

| Variable         | Where                                                     | Meaning                                                                                                 |
| ---------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `SITE_ORIGIN`    | The environment of the site's build job                   | The site's own address, `https://…` without a trailing slash. Used in every canonical link and preview. |
| `SITE_INDEXABLE` | The environment `production-site-build`, since 2026-12-31 | `true` lets search engines list the site. Absent, every page says `noindex` and the sitemap is empty.   |

- **Search engines may list the site** since you turned the switch on at Launch, 2026-12-31. The CV, not-found pages and every `pages.dev` address stay `noindex`. `noindex` keeps nobody out: publish nothing confidential on the strength of it.
- **To turn it off:** in GitHub, Settings > Environments > `production-site-build`, delete the variable `SITE_INDEXABLE`, then run `deploy-site` from the Actions tab ([Deployments](#deployments)): the CMS says Live and shows no [Rebuild site]. **To turn it on again,** add the variable with the value `true` and run it once more. Search engines can take weeks to drop a page they have listed.
- **`deploy-site` checks the served Homepage against the switch** and fails if the two disagree: `noindex` missing without the switch, or still there with it. The check comes after the upload, so the new site is already serving when it fails.
- **A wrong value stops the deployment**, and the site keeps serving. The log says which setting is wrong, or only that the build failed: then check both variables.
- **Link previews** (`og.png` beside each page) are drawn during the build. Emoji are left out of the card and an arrow like → becomes ›; the page itself keeps the title as you wrote it. A title in a script other than Latin and Cyrillic gets a neutral card with the word "Portfolio".
- **Messengers, LinkedIn and search engines keep their own copy** of a title, description and image. A removal on our side does not reach it.
- **An old preview in Telegram** (no image, an old title or description) is usually such a copy. Open the page to see that it is right, then send its link to Telegram's [@WebpageBot](https://t.me/WebpageBot), which refreshes the copy, and share it again. To see at once whether the cache is to blame, add `?v=2` to the link: Telegram takes it for a new one. Messages already sent can keep the old preview.

### Withdrawn content

Text and images that you remove and publish again without are not gone at once:

- They stay public until the next **successful** deployment. If that deployment fails, or a build that was already running deploys them once more, they stay until one succeeds. Check that the CMS shows Live.
- **After it, old copies can stay public for up to about two weeks.** Cloudflare Pages keeps every file it has served in a cache of its own, for a week and per location, and serves it when the current version no longer has that address. The purge at the end of a deployment does not reach that cache: shown on 2026-12-28 ([staging-checklist.md](staging-checklist.md), "Removal drill"). Our own zone can keep an image for another week from there. This is an accepted limitation. An address that still exists, such as the Homepage or the Projects page, shows its new content at once.
- Older deployments still hold them, behind Cloudflare Access, until the end of the next successful `deploy-site` run, which deletes them.

**The CV** (`/cv.pdf`) follows the same rules, with one difference: it always has the same address.

- **Replaced:** the new release serves the new file at that address. Seen on 2026-12-30: at once after the deployment, from two networks ([staging-checklist.md](staging-checklist.md), "Downloadable CV"). Browsers and other caches can keep the old file for a while.
- **Removed:** publish the Profile without it. The link disappears with the next deployment, and old copies of the file can stay for up to about two weeks, like an image's. Seen on 2026-12-30: two minutes after the deployment, whoever knew the address still got the file, from two networks. That copy still says `noindex`, but opens in the browser instead of being downloaded.
- **Uploaded or saved, but not published:** only you can open it. The database deletes a file that nothing names any more with the next Save, Discard or Publish of the Profile, once it is a day old. Backups keep it for up to 90 days.
- **It must go at once:** the takedown below, with the path `cv.pdf`.

Whoever downloaded it keeps it.

Two manual actions can bring withdrawn content back. Never promote an older deployment in Cloudflare's dashboard after a removal: revert the commit instead, which rebuilds from the current content. After restoring an older database, review the content before you press [Rebuild site] ([After every restore](#after-every-restore)).

**Unpublish** withdraws a whole Project in the CMS. The site is deployed without it, which takes about four minutes, and then the API asks every public address of the Project from outside. Only that check makes the CMS say "Removal check passed".

- **Keep the Projects list or the editor open in the foreground until then.** The check runs only while one of them is. With the CMS closed, in a background tab or on another page nothing is checked, and no e-mail tells you: open the Projects list and look for "Removal requested" or "Removal failed". A failed deployment still sends GitHub's e-mail.
- **"Removal failed" with old copies from the cache** is likely when somebody opened the page shortly before. Neither [Rebuild site] nor a purge clears them. Press [Check again] later, or follow the takedown below if it cannot wait.
- **"No clear answer"** (an error 500, no answer, Cloudflare Access): press [Check again]. While the site or the withdrawn addresses are closed with Access, no check can pass.
- **What "Removal check passed" means.** Every address answered 404, twice, asked from one place (Frankfurt), at that time. It is not proof that the content is gone everywhere: in the drill the check passed while Vienna and Amsterdam still served every page. Browsers, search engines and archives are not covered either.
- A Project can be deleted only once its removal check has passed. After a database restore, an earlier check counts no more: press [Rebuild site], and the check runs again.

### Emergency takedown

For content that must stop being public now. Closing it with Cloudflare Access is the only measure here that reaches old copies: neither a deployment nor a purge does. Rehearsed on 2026-12-28: once it began to take effect, every address asked for the login in both test locations within a minute. Step 1 ends public access whatever the CMS, the build or the caches do. The whole site shows a login for the time being, and [the uptime alert](#the-uptime-alert) sends an e-mail: that is expected.

1. **Close the whole domain.** Cloudflare dashboard, Zero Trust, Access controls, Applications, `portfolio-site-production`: add the domain with an empty path as another public hostname, and save. Leave the rest of the application as it is. In a private window open a page **and** an image that held the content: both must show the Access login. If one does not, check the entry; do not go on.
2. **Note the addresses, then withdraw the content.** Sign in through Access and open the pages that hold it. Copy the address of every image that has to go (right-click, Copy Image Address): once the page is gone, nothing shows them any more. Then unpublish the Project, or remove the text or image and publish again. If the CMS, the build or the deployment fails, leave the site closed and repair that first: nothing is public meanwhile. The CMS cannot check now and says that it got no clear answer. That is right.
3. **Close the withdrawn addresses for longer.** In Applications, open `portfolio-withdrawn-content`, or create it: self-hosted, one Allow policy with only your e-mail address. Add the domain once for each of these paths; an entry covers everything below it:
   - `en/work/<slug>` and `uk/work/<slug>` for a whole Project, its ADR pages included;
   - `en/work/<slug>/adr/<number>` and `uk/work/<slug>/adr/<number>` for an ADR removed from a Project that stays;
   - `media/<the long code>` for each image: the part between `/media/` and the last `/` in the image's address. Leave out an image that another published page still shows, or it disappears there;
   - `cv.pdf` for the CV. While the entry stands, a new CV at that address asks for the login too;
   - a page that stays but shows less (Homepage, Profile, Projects page) needs no entry: its new version replaces the old one.
4. **Open the rest of the site.** When the `deploy-site` run has succeeded, remove the entry of step 1 and save. At once, in a private window and from a second network (a phone without Wi-Fi), open the withdrawn pages and images: each must ask for the login. Then the Homepage, the Projects page and the Profile, in both languages: they must open and no longer show the withdrawn title, text or image. **If a withdrawn address shows anything but the login, repeat step 1 at once** and leave the whole site closed instead.

**Ending the restriction.** Not before eight days after that run, and then only when all of this holds. The date alone ends nothing.

1. In the dashboard, the domain, Caching, Configuration: Purge Everything. It clears what our own zone still holds; before the eight days it achieves nothing.
2. Sign in through Access and open every closed address, from two networks: each is a 404.
3. Remove the entries and save. At once, open the addresses in a private window from both networks. Only a 404 counts, never an error 500. **If one shows the content, put the entries back**, wait another week and start again.
4. In the CMS press [Check again].

Publishing the Project again at the same address needs its entries removed first, or visitors get the login.

Copies in browsers, search engines, messengers and archives are out of reach: ask those services to remove them. Seen on 2026-12-30, after a CV had been replaced: the address itself opened the new version in Telegram, while the file card that Telegram had made of it earlier still opened the old one.

### NDA-sensitive content

- **Real Commercial content must not be published before Story 19.3's drill shows that the emergency takedown works** (result: [staging-checklist.md](staging-checklist.md), "Removal drill"). Publish it only if you accept that a normal Unpublish takes effect everywhere only after up to about two weeks, and that closing it at once means the takedown above. This is an Owner operational rule, not an enforced technical restriction: no code checks it, and there is no environment switch. Until then, publish invented Commercial content only.
- Confidential source material (code, internal documents, restricted screenshots, names or metrics without permission) is never published. The checklist does not make it publishable.
- **Every deployment needs the names the site must never show**: the secret `SITE_SCAN_DENYLIST` of `production-site-build`, one entry per line, matched anywhere in a text file whatever the case. "Verify gates" prints how many entries it used. If the secret is missing, empty or blank, it says "SITE_SCAN_DENYLIST has no entry" and nothing is deployed: store the full list again and [rebuild the site](#deployments). GitHub never shows a stored value, so keep the list elsewhere, and never in the repository or a log. The scan reads no image and no PDF, and misses a name that is split by markup or spelled differently.

**"The CMS cannot verify the NDA status of this item."** Publish is refused, and the checklist cannot help. If the unverifiable version is live, the export also fails with `nda_snapshot_sensitive`, `nda_effective_sensitive`, `invalid_source` or `unsupported_schema_version` in the API's log, with the item and revision ids. Nothing deploys and the old site keeps serving. The application never writes such a version, so something else changed the database, or the API is older than its data.

1. If the API was rolled back, roll forward ([Rolling back NDA approvals](#rolling-back-nda-approvals)).
2. Otherwise find what wrote to the database, then [restore](#backup-and-restore) to a point before it.
3. Never add a row to `nda_confirmation` or change a revision by hand: that would record a review nobody did.

## Admin CLI

The only way to manage the Owner's credentials. It runs from the Owner's machine and in a real terminal, never in CI or on Cloud Run:

```sh
pnpm install --frozen-lockfile && pnpm build:contracts && pnpm --filter @portfolio/api build
export ADMIN_DATABASE_URL="$(gcloud secrets versions access latest --secret="$PROVISION_ENVIRONMENT-admin-database-url" --project="$GCP_PROJECT_ID")"
export BETTER_AUTH_SECRET="$(gcloud secrets versions access latest --secret="$PROVISION_ENVIRONMENT-auth-secret" --project="$GCP_PROJECT_ID")"
export AUTH_ORIGIN="<PRODUCTION_URL>"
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

Every command ends all sessions. The authenticator address and the backup codes are shown once. The app labels every environment's entry the same, so name it after the environment before you type a code: the code of another entry is refused. Store the codes offline, apart from the providers' recovery codes.

If the process is killed during `owner create`, run `totp enrol` to finish the enrolment. If it is killed during another command, run `sessions revoke`.

## Secret inventory and rotation

A Pages token covers every project of its Cloudflare account: any other token with Pages Edit there could replace the site.

After rotating a value in Secret Manager, redeploy (a `main` run, or the deploy job again), then destroy the older versions.

| Secret                               | Stored in                                                            | Rotation                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Database passwords, API and migrator | Secret Manager `<env>-database-url`; `<env>` environment secret      | `provision.sh neon` rotates both                                                                                                       |
| Neon owner password                  | Neon console, password manager                                       | In the Neon console; `provision.sh` with `neon`, `admin-role` and `backup-role`, and a recovery, ask for it                            |
| Admin database URL                   | Secret Manager `<env>-admin-database-url`, the Owner only            | `ROTATE_ADMIN_PASSWORD=1 provision.sh admin-role`                                                                                      |
| Auth secret                          | Secret Manager `<env>-auth-secret`                                   | [Below](#the-auth-secret)                                                                                                              |
| Export credential, artifact key      | `deploy-site` environment secrets; only a digest reaches the API     | `tooling/site-release/provision.sh github`, then a `main` run                                                                          |
| GitHub dispatch token                | Secret Manager `<env>-github-dispatch-token`                         | Expires after a year ([dates](#expiry-dates)). Create a new one, `ROTATE_GITHUB_DISPATCH_TOKEN=1 provision.sh publish`, revoke the old |
| API's Access service token           | Secret Manager `<env>-site-access-client-id`, `-secret`              | Expires after a year. `ROTATE_API_SERVICE_TOKEN=1 tooling/site-release/provision.sh cloudflare`                                        |
| CI's Access service token            | `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`                     | Expires after a year. `ROTATE_SERVICE_TOKEN=1 tooling/site-release/provision.sh cloudflare`                                            |
| Cloudflare purge token (production)  | `CLOUDFLARE_PURGE_TOKEN` in `production-site-deploy`                 | Create a new one (Cache Purge, this zone only), `ROTATE_PURGE_TOKEN=1 tooling/site-release/provision.sh cloudflare`, revoke the old    |
| Cloudflare Pages deploy token        | `CLOUDFLARE_API_TOKEN`                                               | Create a new one (Pages Edit only), store it with `gh secret set`, revoke the old                                                      |
| Backup job's database password       | Secret Manager `<env>-backup-database-password`                      | `ROTATE_BACKUP_PASSWORD=1 provision.sh backup-role`; the next run reads it                                                             |
| Backup job's R2 token                | Secret Manager `<env>-backup-r2-access-key-id`, `-secret-access-key` | Create a new one, `ROTATE_BACKUP_R2_TOKEN=1 provision.sh backup`, revoke the old                                                       |
| Monitor's ping address               | Secret Manager `<env>-backup-ping-url`                               | New address at the monitor, then `ROTATE_BACKUP_PING_URL=1 provision.sh backup`                                                        |
| Backup private key                   | The Owner's password manager and one offline copy, nowhere else      | [Change the key](#the-backup-key)                                                                                                      |
| Google Cloud access for CI           | Nowhere: short-lived tokens per job                                  | Nothing to rotate                                                                                                                      |
| Media bucket                         | Nowhere: the API uses its own service account                        | Nothing to rotate                                                                                                                      |

Between an export credential's rotation and the API's next deploy, `deploy-site` fails with 401 and the site keeps serving. Run it again afterwards.

### Expiry dates

What stops working by itself. Set a calendar reminder 30 days before each production date, and rotate all production tokens on the same day, once a year. That includes the two without an expiry date, the Pages deploy token and the purge token: they have none, so that a forgotten date never stops a deployment. An expired dispatch token shows in the CMS as a failed deployment start; an expired Access token stops every deployment.

| Credential                                | Environment | Expires on |
| ----------------------------------------- | ----------- | ---------- |
| GitHub dispatch token                     | production  | 2027-12-25 |
| Access service tokens, the API's and CI's | production  | 2027-12-27 |
| Domain (renews by itself; check the card) | production  | 2027-12-27 |

### The auth secret

```sh
openssl rand -base64 32 | gcloud secrets versions add "$PROVISION_ENVIRONMENT-auth-secret" --data-file=- --project="$GCP_PROJECT_ID"
```

Then redeploy and run `totp enrol` with the new secret. Rotation signs everyone out and makes the stored authenticator secret and the backup codes unreadable.

### The GitHub dispatch token

A fine-grained personal access token for this repository only, with one permission: Actions, read and write. It expires after a year. Do not add another permission: with Deployments or Administration it could approve a release or change who does. Type it only at the hidden prompt of `provision.sh publish`.

## When a secret is compromised

Rotate it at once as above, then:

| Compromised                   | What it allows                                                                                  | Then                                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| API or migrator password      | The content database                                                                            | Redeploy so running instances pick up the new one                                              |
| Backup database password      | Reading the whole database, the sign-in tables included                                         | `sessions revoke`, `password set`, `totp enrol`                                                |
| Backup job's R2 token         | Reading encrypted files; deleting dumps older than 30 days; adding a false backup               | Compare each backup with the [job's log](#restoring-a-backup) before using it                  |
| Backup private key            | Reading a backup, for someone who can also read the bucket                                      | [The backup key](#the-backup-key)                                                              |
| Admin database URL            | The sign-in tables, no content                                                                  | `sessions revoke`, `password set`, and review the sign-in tables                               |
| Auth secret                   | Forged sessions; with the database, the authenticator secret and codes                          | `totp enrol`, and review the sessions                                                          |
| Export credential             | Reading the published content                                                                   | Check when `/api/export` answered 200. The logs hold no address, so they cannot show who asked |
| GitHub dispatch token         | Starting, repeating, cancelling and reading workflow runs; no code, secret, setting or approval | Review the Actions runs. A run can deploy only what is published, from the commit the API runs |
| Cloudflare Pages deploy token | Replacing or deleting the public site                                                           | Review the project's deployments, then run `deploy-site`                                       |
| Cloudflare purge token        | Emptying the domain's cache                                                                     | Nothing more                                                                                   |
| An Access service token       | Reading `version.json`                                                                          | Nothing more                                                                                   |
| Artifact key                  | A build at most a day old, for someone who can also download the artifact                       | Nothing more                                                                                   |
| Google account or CI access   | That environment's project                                                                      | Disable the identity provider (below), then review the Cloud Run revisions and the images      |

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

An API older than Story 15.1 cannot open a draft that holds an image. Remove the images from every draft and save, or discard the changes, then revert. The bucket and `MEDIA_BUCKET` can stay. The application deletes only single unused images, on your order in the CMS (Story 20.3); if you empty the bucket by hand, delete the `media_asset` rows with it, or a repeated upload returns an image without its files.

### Rolling back the CV

**A rollback never has to wait for the CV.** Go back first ([Going back at once](#when-a-production-release-fails)), whatever the CMS can still do. While a CV is published or saved, code older than Story 20.3 behaves like this:

- **The public site does not change.** It is static: it stays up, with the CV and its link, and needs neither the API nor the CMS.
- **Sign-in and the Projects work** in the CMS. The Profile and its Preview do not open.
- **No deployment succeeds.** The export refuses a published Profile that names a CV, and after going back `deploy-site` also refuses the older commit. What you publish is kept, and reaches the site after one of these steps.

Then choose one:

1. **Move forward (the normal way).** Fix the fault on top of the current code, or revert only the faulty part. The CV stays, and there is nothing to remove.
2. **Stay on the older code.** Only this needs the CV out of the Profile. If the 20.3 CMS still works, use [Remove] in the Profile, Save and Publish before the revert (Discard is not enough: the live version still names it). Otherwise use the script below, before or after going back: it needs a CMS you can sign in to and either API, not the Profile page.
3. **Neither API starts.** Then the CV is not the reason: read the log of the revision, and see [Backup and restore](#backup-and-restore). The site stays up meanwhile.

**The CV itself must stop being public at once?** That needs no API either: the [emergency takedown](#emergency-takedown), with the path `cv.pdf`.

**Removing the CV without the Profile page.** Sign in to the CMS, open the browser's developer tools on the Projects page, and run this in the console. It publishes the Profile as it is stored now, without the CV, through the API's normal checks. It stops at the first refusal and can be run again.

```js
await (async () => {
  const call = async (method, path, etag, body) => {
    const response = await fetch(`/api/profile${path}`, {
      method,
      headers: {
        "x-portfolio-csrf": "1",
        ...(etag && { "if-match": etag }),
        ...(body && { "content-type": "application/json" }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(`${method} ${path}: ${response.status} ${data.code}`);
    }
    return { data, etag: response.headers.get("etag") };
  };
  const ask = (text) => {
    if (!confirm(text)) throw new Error("Stopped. Nothing was published.");
  };

  const read = await call("GET", "");
  if (read.data.contentState !== "published") {
    ask("The Profile has unpublished changes. Publish them too?");
  }
  const { cv, ...body } = read.data.body;
  const { governance } = read.data;
  const saved = await call("PUT", "", read.etag, { body, governance });
  let confirmation;
  if (saved.data.nda.review !== "none") {
    ask("Do all eight points of the NDA checklist (PRD, FR-36) hold?");
    confirmation = {
      ndaConfirmation: {
        checklistVersion: 1,
        confirmedItems: [
          "no_confidential_material",
          "names_permitted",
          "images_safe",
          "metrics_approved",
          "examples_labelled",
          "nothing_fabricated",
          "links_public",
          "external_approval",
        ],
      },
    };
  }
  await call("POST", "/publish", saved.etag, confirmation);
  return cv ? "Published without the CV." : "Published. There was no CV.";
})();
```

The public file and its link disappear with the next successful deployment. The script's Publish starts one; if you have gone back already, that one is refused, and the release of the revert brings it. The uploaded file stays in the database until 20.3 or newer code runs again and the Profile is saved. The migration's two tables can stay: older code does not touch them. (Tried on 2026-12-30 with the code before this story on a local database, also with unpublished changes and an NDA-sensitive Profile.)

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
     --bucket="portfolio-backup-$PROVISION_ENVIRONMENT" --location=europe-west3 --view=_AllLogs \
     --format='table(timestamp,jsonPayload.run_id,jsonPayload.event,jsonPayload.step,jsonPayload.reason,jsonPayload.http_status,jsonPayload.exit_code)'
   ```

2. If the last run ended with `backup.complete` and `backup.ping_failed`, the backup exists and only the ping was lost. No lines at all means that the job did not start: look at the schedule in Cloud Scheduler.
3. Otherwise fix the cause, start the job by hand, and check that `backup.complete` appears:

   ```sh
   gcloud run jobs execute "portfolio-backup-$PROVISION_ENVIRONMENT" --project="$GCP_PROJECT_ID" --region=europe-west3 --wait
   ```

| Step                      | Usual cause                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configuration`           | A missing setting, or no public key in the image: run `provision.sh backup` again                                                                                                                    |
| `connect`                 | Neon is down or out of its free allowance, or the password changed: `ROTATE_BACKUP_PASSWORD=1 provision.sh backup-role`                                                                              |
| `dump`                    | A migration held a lock, or a table the backup role cannot read. Start the job again first                                                                                                           |
| `scratch_restore`         | The dump is damaged, a migration renamed one of the tables that are left out, or Neon added something of its own to the database that does not restore elsewhere                                     |
| `upload_dump`, `complete` | HTTP 401 or 403: the R2 token was revoked or changed, or the endpoint is not the one of the bucket's jurisdiction. 409: the object exists and is locked; start the job again                         |
| `upload_images`           | `image_missing_or_damaged`: an image was deleted in the CMS while the job ran, and its retry succeeds; or the media bucket lost one: [put it back](#recovering-images), or undelete it within 7 days |
| `verify`                  | The bucket does not hold everything: read the lines before it                                                                                                                                        |

After 24 hours the target is missed, and only Neon's 6 hours cover newer changes: avoid larger edits until a run completes. After 30 days no dump is protected from deletion any more. After 90 days none is left; the images stay.

A database migration can fail while a backup is reading, because both need the same locks. Run the failed job again.

### Closing the API

Before any restore into an environment's database, and until `post-restore` has finished:

1. Check that no `deploy-site` or `main` run is active, and do not merge: `gh run list --limit 5`.
2. Close the API: `gcloud run services update "portfolio-api-$PROVISION_ENVIRONMENT" --ingress=internal --region=europe-west3 --project="$GCP_PROJECT_ID"`. The public site keeps serving.

### After every restore

1. [Bring the schema up to date](#bringing-the-schema-up-to-date).
2. Find the deployed content version N: the line "Export: … content version N" in the last successful `deploy-site` run.
3. Run `post-restore --deployed-version N` with the [admin CLI](#admin-cli). It ends every session, makes every open editor tab stale, and raises the content version above both the restored one and N. It can be repeated.
4. Open the API again, with `--ingress=all` in the command above.
5. Sign in and review the content: whatever was published or withdrawn after the restore point is not in it, a CV you have replaced or removed since included. Images deleted since [must be recovered too](#recovering-images). **Check NDA-sensitive items first:** a restore can bring back an approved version you have since withdrawn, and its approval is still valid, so nothing would stop it. Nothing rebuilds by itself. When it is right, press [Rebuild site].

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
gcloud run services update "portfolio-api-$PROVISION_ENVIRONMENT" --revision-suffix="restored-$(date +%s)" --region=europe-west3 --project="$GCP_PROJECT_ID"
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
export BACKUP_REMOTE="r2:portfolio-backup-$PROVISION_ENVIRONMENT"
export RCLONE_CONFIG_R2_ENDPOINT=https://<account id>.eu.r2.cloudflarestorage.com
restore() { docker run --rm -it -e BACKUP_REMOTE -e RCLONE_CONFIG_R2_ENDPOINT -e RCLONE_CONFIG_GCS_ACCESS_TOKEN portfolio-backup:local /opt/backup/restore.sh "$@"; }
restore list
```

Then find what the job logged about the backup you chose:

```sh
gcloud logging read 'jsonPayload.event="backup.complete"' --project="$GCP_PROJECT_ID" --freshness=90d \
  --bucket="portfolio-backup-$PROVISION_ENVIRONMENT" --location=europe-west3 --view=_AllLogs \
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

For a lost bucket, run `provision.sh media` first. An image deleted in the last 7 days, in the CMS or by hand, can also be undeleted in the Google Cloud console.

**After a restore of the database alone** (Neon's history, or a backup without its images), the restored content can name images that were deleted in the CMS since. The build then stops with `answered 502`, and `media object missing` in the API's log names each asset. Bring them back before you press [Rebuild site]: undelete them within 7 days, or recover them from the backup as above. The backup bucket keeps every image it ever stored.

### Rehearsal

Restores the newest backup into a throwaway PostgreSQL on this computer. It uses the read-only R2 token and no credential of a live database or media bucket. Record the time in the [checklist](staging-checklist.md).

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

Then try `post-restore` on it, with throwaway settings instead of the live ones: `ADMIN_DATABASE_URL=postgres://portfolio_admin@127.0.0.1:55432/portfolio`, `BETTER_AUTH_SECRET="$(openssl rand -base64 32)"` and `AUTH_ORIGIN=http://localhost`. At the end, `docker stop portfolio-rehearsal` deletes the restored database.

[`tooling/backup/test-local.sh`](../tooling/backup/test-local.sh) rehearses everything with synthetic content and no cloud access, failures included. Run it after changing the backup scripts, the role scripts or a migration.

### Setting up backups

Once per environment, after `provision.sh media`:

1. **The key.** Build the image, `docker build -t portfolio-backup:local tooling/backup`, then see [The backup key](#the-backup-key). Commit the public key in `tooling/backup/recipient.txt`.
2. **The account.** Create a Cloudflare account used only for backups, with its own e-mail and password login and MFA: not the account that hosts the site, and not a Google sign-in, so that losing either leaves the backups reachable. Store its recovery codes offline.
3. **The bucket.** In R2, create `portfolio-backup-<env>`: Standard storage, no public access, EU jurisdiction. The jurisdiction decides the address and cannot be changed later: `https://<account id>.eu.r2.cloudflarestorage.com` for the EU, without `.eu` for a bucket with only a location hint. The wrong one answers 403 `AccessDenied`, although the token is right. In its settings:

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
   probe="$BACKUP_REMOTE/db/lock-test-<date>/probe.txt"
   echo x | rclone --config "" --retries 1 rcat "$probe"
   rclone --config "" --retries 1 deletefile "$probe"
   echo y | rclone --config "" --retries 1 rcat "$probe"
   printf 'user = "%s:%s"\n' "$RCLONE_CONFIG_R2_ACCESS_KEY_ID" "$RCLONE_CONFIG_R2_SECRET_ACCESS_KEY" |
     curl --config - --aws-sigv4 aws:amz:auto:s3 --output /dev/null --silent \
       --write-out '%{http_code}\n' "$RCLONE_CONFIG_R2_ENDPOINT/${BACKUP_REMOTE#r2:}?lifecycle="
   ```

   Expected: the first line succeeds, then 409 twice (`ObjectLockedByBucketPolicy`), then 403. If the last answers 200, the token can manage the bucket: revoke it. The probe is an object of its own, so no backup is at risk; it stays for 90 days, and `restore.sh` ignores it.

### The backup key

```sh
docker run --rm portfolio-backup:local age-keygen | pbcopy
```

Run it in your own terminal, never through an assistant or a CI job, and with every clipboard history and sync off. It prints only the public key; the private one goes to the clipboard. Store the line `AGE-SECRET-KEY-1…` in the password manager and in one independent offline copy, then clear the clipboard (`pbcopy </dev/null`). To test a copy, enter it at this hidden prompt: it must give the same public key.

```sh
printf 'Private key line (hidden): '; read -rs K; echo
printf '%s\n' "$K" | docker run --rm -i portfolio-backup:local age-keygen -y; unset K
```

Only the public key, `age1…`, goes into the repository. The private key is never stored in Google Cloud, Cloudflare or GitHub.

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

Expected to be under $1 a month. The fixed part is the stored secrets: Google gives 6 active secret versions free for the whole billing account, then charges about $0.06 a month for each (read 2026-12-26). Production has 10, so about $0.24. A rotated secret's old version counts until it is destroyed. The rest stays inside the free tiers; 200 images add about $0.03. Backups stay inside them too: about two short job runs a day, and less than R2's free 10 GB. Every site build downloads every published image from Cloud Run, at $0.12 per GiB (Frankfurt, read 2026-12-23): 50 images of about 1 MB each and 100 builds a month are about 5 GB, or $0.60. Look again above 20 GB a month. Neither the backup images nor production's API images are cleaned up. An API image adds about 14 MB, so 500 `main` runs are about 7 GB, or $0.70 a month. The Cloud Run spend cap is $5 a month and pauses the service until the next month. It is not a hard limit: enforcement lags, and outgoing traffic is not fully covered, so a bad month could cost about $10 to $15. The budgets only send alerts. The uptime check costs nothing: it stays far below the free million a month, and Google exempts alerts on uptime checks from the charge for alerting it announced for September 2027 at the earliest (read 2026-12-26). The domain is paid once a year ($11.17 on 2026-12-27). Neon stops when its free allowance is used up, which costs availability, not money.

After a quiet period the first request takes a few seconds, because Cloud Run and Neon both start from zero.
