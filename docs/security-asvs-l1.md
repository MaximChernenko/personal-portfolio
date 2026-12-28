# Security self-assessment: OWASP ASVS 5.0, Level 1

NFR-SEC-5, story 19.2. Assessed on 2026-12-28 by reading the code and by anonymous requests to production. It is a self-assessment, not an audit. The numbers are those of [ASVS 5.0.0](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0), whose Level 1 has 70 requirements.

**Result:** 56 met, 13 not applicable, 1 met in another way (V6.2.3). Three gaps were found and closed in this story: V6.2.4, V7.2.4 and V15.1.1.

What is assessed: the API with the CMS (Cloud Run), the public site (static files on Cloudflare Pages) and the admin command line. There is one user, the Owner, and no registration.

## V1 Encoding and sanitization

| No.   | Result         | Evidence                                                                                                                                                 |
| ----- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.2.1 | Met            | React escapes all output. The only raw HTML is constant scripts and the JSON-LD block, which has an escaping serializer (`apps/site/app/json-ld.tsx`)    |
| 1.2.2 | Met            | Links in content are `https:` with a host or `mailto:` only, checked at Save and again at render (`isAllowedLinkHref`); paths come from `routePath` only |
| 1.2.3 | Met            | JSON-LD as above; the CSP allows scripts by hash only                                                                                                    |
| 1.2.4 | Met            | Kysely with bound parameters everywhere                                                                                                                  |
| 1.2.5 | Met            | The API starts no operating system command                                                                                                               |
| 1.3.1 | Met            | Rich text is stored as a validated node tree with an allowlist (`packages/contracts/src/rich-text.ts`), never as HTML                                    |
| 1.3.2 | Met            | No `eval` and no `new Function`; Zod's use of it is switched off; the CSP forbids it                                                                     |
| 1.5.1 | Not applicable | No XML is parsed                                                                                                                                         |

## V2 Validation and business logic

| No.   | Result | Evidence                                                                                                                                            |
| ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1.1 | Met    | The Zod schemas in `packages/contracts`, with their limits, are the documentation and the check                                                     |
| 2.2.1 | Met    | Strict schemas: unknown fields, wrong types and overlong values are refused                                                                         |
| 2.2.2 | Met    | The API validates every request itself; the CMS uses the same schemas only to help                                                                  |
| 2.3.1 | Met    | State changes are transactions with `If-Match`, backed by database constraints and triggers; the NDA checklist cannot be skipped (AD-4, AD-5, AD-9) |

## V3 Web frontend security

| No.   | Result | Evidence                                                                                                                                                   |
| ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.2.1 | Met    | `nosniff` and a CSP on every answer of both hosts; images are always WebP files the API made itself                                                        |
| 3.2.2 | Met    | React text nodes                                                                                                                                           |
| 3.3.1 | Met    | `Secure` cookies with the `__Secure-` prefix (`auth-routes.test.ts`)                                                                                       |
| 3.4.1 | Met    | HSTS for one year on both hosts, on errors too                                                                                                             |
| 3.4.2 | Met    | The API sends no CORS header. The site sends `*`: public static files without credentials                                                                  |
| 3.5.1 | Met    | Exact `Origin`, `Sec-Fetch-Site` and a fixed custom header on every change (`csrf.ts`); a foreign origin gets 403 on production                            |
| 3.5.2 | Met    | As 3.5.1: a request without the custom header is refused, whether or not the browser asked first                                                           |
| 3.5.3 | Met    | No GET route changes content (`route-policies.test.ts` keeps the list). Reading the session may remove an expired one and counts towards the request limit |

## V4 API and web service

| No.   | Result         | Evidence                                                                                                    |
| ----- | -------------- | ----------------------------------------------------------------------------------------------------------- |
| 4.1.1 | Met            | Types match on both hosts. Cloudflare sends `sitemap.xml` without a charset; the file declares UTF-8 itself |
| 4.4.1 | Not applicable | No WebSocket                                                                                                |

## V5 File handling

| No.   | Result | Evidence                                                                                                       |
| ----- | ------ | -------------------------------------------------------------------------------------------------------------- |
| 5.2.1 | Met    | Size and pixel limits before decoding, one upload at a time (`media.ts`)                                       |
| 5.2.2 | Met    | The first bytes and the decoder decide; name and declared type decide nothing, and every image is written anew |
| 5.3.1 | Met    | A private bucket and a static host: nothing uploaded can run                                                   |
| 5.3.2 | Met    | Object names come from the asset's id and the content's hash; the file name is a label only                    |

## V6 Authentication

| No.   | Result                 | Evidence                                                                                                                                                                                                                                                 |
| ----- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1.1 | Met                    | AD-14 and `auth.ts`: 3 sign-in attempts per 10 seconds and address; 10 wrong codes lock the second factor for 15 minutes. A wrong password never locks the account                                                                                       |
| 6.2.1 | Met                    | At least 8 characters. Fifteen or more are recommended for the one account there is                                                                                                                                                                      |
| 6.2.2 | Met                    | `admin password set` (runbook, "Admin CLI")                                                                                                                                                                                                              |
| 6.2.3 | Met in another way     | Changing it does not ask for the old password: the command is also the way back after losing it. It needs the database's admin credential and the auth secret, which only the Owner can read, and it ends every session. No such change exists over HTTP |
| 6.2.4 | Met, closed 2026-12-28 | `apps/api/src/cli/common-passwords.ts`: 3,309 common passwords are refused                                                                                                                                                                               |
| 6.2.5 | Met                    | Length is the only rule besides the list                                                                                                                                                                                                                 |
| 6.2.6 | Met                    | `type="password"`; hidden input in the command line                                                                                                                                                                                                      |
| 6.2.7 | Met                    | Pasting works; `autocomplete` names the fields for password managers                                                                                                                                                                                     |
| 6.2.8 | Met                    | The password goes to the hash function as typed                                                                                                                                                                                                          |
| 6.3.1 | Met                    | As 6.1.1, kept in the database across instances (`auth-throttling.integration.test.ts`)                                                                                                                                                                  |
| 6.3.2 | Met                    | No default account: production's Owner was created by hand                                                                                                                                                                                               |
| 6.4.1 | Not applicable         | No generated initial password                                                                                                                                                                                                                            |
| 6.4.2 | Met                    | No hints or secret questions                                                                                                                                                                                                                             |

A second factor (TOTP or a backup code) is required for every sign-in, which is more than Level 1 asks.

## V7 Session management

| No.   | Result                 | Evidence                                                                                                 |
| ----- | ---------------------- | -------------------------------------------------------------------------------------------------------- |
| 7.2.1 | Met                    | Sessions are rows in the database, read on every request; the cookie cache is off                        |
| 7.2.2 | Met                    | Created per sign-in, for 12 hours at most, never extended                                                |
| 7.2.3 | Met                    | Random tokens of the framework (32 characters), signed in the cookie                                     |
| 7.2.4 | Met, closed 2026-12-28 | Every sign-in makes a new session and ends the one the browser had (`auth-sessions.integration.test.ts`) |
| 7.4.1 | Met                    | Sign-out deletes the row; an expired one is refused and removed at the next sign-in                      |
| 7.4.2 | Not applicable         | One account, never disabled. Every admin command ends all sessions                                       |

## V8 Authorization

| No.   | Result | Evidence                                                                                                     |
| ----- | ------ | ------------------------------------------------------------------------------------------------------------ |
| 8.1.1 | Met    | AD-15; the policy of every route is listed in `route-policies.test.ts`                                       |
| 8.2.1 | Met    | A route without a declared policy does not start; owner routes answer 401 without a session                  |
| 8.2.2 | Met    | One owner of all data. The export credential opens the export and its images only; database roles are narrow |
| 8.3.1 | Met    | Decided in the API, before the handler                                                                       |

## V9 Self-contained tokens, V10 OAuth and OIDC

| No.                                    | Result         | Evidence                                                   |
| -------------------------------------- | -------------- | ---------------------------------------------------------- |
| 9.1.1, 9.1.2, 9.1.3, 9.2.1             | Not applicable | The application issues and accepts no self-contained token |
| 10.4.1, 10.4.2, 10.4.3, 10.4.4, 10.4.5 | Not applicable | It is no authorization server                              |

## V11 Cryptography

| No.    | Result | Evidence                                                                                                                                           |
| ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11.3.1 | Met    | No block mode of our own                                                                                                                           |
| 11.3.2 | Met    | XChaCha20-Poly1305 for the backup codes, age for the backups                                                                                       |
| 11.4.1 | Met    | SHA-256, HMAC-SHA-256 and scrypt. Authenticator apps compute codes with HMAC-SHA-1 (RFC 6238), where its known weakness, collisions, plays no part |

## V12 Secure communication

| No.    | Result | Evidence                                                                        |
| ------ | ------ | ------------------------------------------------------------------------------- |
| 12.1.1 | Met    | Both hosts accept TLS 1.2 and 1.3 and refuse 1.0 and 1.1 (tested on production) |
| 12.2.1 | Met    | HTTP only redirects to HTTPS on both hosts                                      |
| 12.2.2 | Met    | Public certificates of Cloudflare and Google                                    |

## V13 Configuration, V14 Data protection, V15 Secure coding

| No.    | Result                 | Evidence                                                                                                                                  |
| ------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 13.4.1 | Met                    | `/.git/config`, `/.env` and `/package.json` answer 404 on both hosts                                                                      |
| 14.2.1 | Met                    | Credentials travel in bodies, headers and cookies only                                                                                    |
| 14.3.1 | Met                    | Nothing of the content is stored in the browser; signing out empties the page, and answers are `no-store`. See [privacy.md](privacy.md)   |
| 15.1.1 | Met, closed 2026-12-28 | [dependency-review.md](dependency-review.md), "Time limits"                                                                               |
| 15.2.1 | Met                    | No production package has a known advisory; two moderate ones remain in development tools, within their limit                             |
| 15.3.1 | Met                    | Every answer is built from a strict schema; the public export has an allowlist of fields, and the release scan looks for Owner-only names |
