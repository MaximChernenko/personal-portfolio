# Staging and Launch checklist

The checks that only real infrastructure can prove (definition-of-done.md, "external real-provider gate"). A story that owns a check records its result here with the date, environment and what was observed. The milestone runs re-check everything listed for that milestone. A check with no record is not verified.

| Check                     | Owner story | Milestones                   | Pass when                                                                                                                                                     | Record |
| ------------------------- | ----------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Staging site access       | 9.15        | M1, M3                       | Unauthenticated requests to the site, per-deployment, preview and alias URLs are refused by Access                                                            | —      |
| Served headers and 404s   | 4.1, 9.15   | M1, M3, M5                   | HTTPS, HSTS, security headers incl. the CSP option, noindex on staging, per-locale 404 with status 404                                                        | —      |
| Proxy trust and client IP | 4.1, 7.4    | M1, M2                       | The API sees the real client IP behind the host proxy; rate limiting keys on it                                                                               | —      |
| Auth on the real origin   | 7.4         | M2                           | Cookie attributes, CSRF negatives through the real origin, one CLI factor rotation, one backup-code sign-in                                                   | —      |
| Publish reaches Live      | 9.12        | M3, M5                       | A Publish shows Live only after the deployed `version.json` reaches its version; note the run duration                                                        | —      |
| NFR-REL-1                 | 9.12        | M1, M3, M5                   | With the API stopped, the published site loads completely (framework caching never counts)                                                                    | —      |
| Stale re-run refused      | 9.15        | M1                           | Re-running an older `deploy-site` run is refused by the deploy job's version check                                                                            | —      |
| Backup and restore        | 11.7, 19.2  | M3, M5                       | Provider restore and a timed dump restore (with media at Launch) within 24 h; heartbeat alert fires                                                           | —      |
| Verified removal          | 12.1        | M4                           | After Unpublish every URL of the item returns 404 from outside with cache bypass                                                                              | —      |
| Removal drill             | 19.3        | before NDA-sensitive content | On the production configuration, a removed item and its media are unreachable on every URL, incl. stale assets and `pages.dev` aliases; Owner's dated verdict | —      |
| Production uptime monitor | 19.1        | M5                           | A forced failure raises the email alert                                                                                                                       | —      |

Milestones: M1 staging usable, M2 secure Owner auth, M3 CMS connected (Technical MVP), M4 complete portfolio, M5 production Launch (`_bmad-output/initiative-portfolio-cms/simplification-proposal-2026-12-09.md` §5).

Known limits that stay recorded until evidence changes them: on Cloudflare Pages, removal by a new deployment alone failed in V1 (R3), `*.pages.dev` has no purge, and Access on stale assets is unverified; V2 ran none of its ordering, failure or removal scenarios.
