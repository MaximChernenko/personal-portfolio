# Privacy inventory

What the public site and the CMS store, send and log (NFR-PRIV-1 to NFR-PRIV-3, story 19.2). Checked on 2026-12-28 in the code and, for headers and cookies, on production. Update it with any change that stores, sends or logs something new.

**The public site sets no cookie, loads nothing from another host and has no analytics.** So it needs no consent banner (NFR-PRIV-3). Analytics may come only after the evaluation NFR-PRIV-4 asks for.

## In a visitor's browser

| Entry          | Where           | Why                                                         | When                                    |
| -------------- | --------------- | ----------------------------------------------------------- | --------------------------------------- |
| `locale`       | Local storage   | The language chosen with the switch                         | Only after the visitor uses it          |
| `theme`        | Local storage   | The theme chosen with the switch                            | Only after the visitor uses it          |
| One reload key | Session storage | Stops an open page from reloading twice after a new release | Only when files of an old page are gone |

Links to GitHub, LinkedIn and evidence pages send nothing until they are pressed, and then without a referrer (`noreferrer`).

## In the Owner's browser (CMS)

| Entry                       | Where         | Why                                             |
| --------------------------- | ------------- | ----------------------------------------------- |
| Session cookie              | Cookie        | Sign-in, 12 hours at most; `Secure`, `HttpOnly` |
| Two-factor challenge cookie | Cookie        | Between the password and the code, minutes      |
| `cms-nav`, `theme`          | Local storage | A hidden navigation, the theme                  |

Content is never written to the browser's storage.

## On servers

| Who                      | What about a visitor                                                                             | How long                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Cloudflare (public site) | As the host, it handles the visitor's address and request. We collect and export no logs from it | As its own terms say                                                                                     |
| Google Cloud (CMS, API)  | Request logs of Cloud Run with address and browser. The API's own log lines hold neither         | 30 days                                                                                                  |
| PostgreSQL at Neon       | The address of whoever opens the CMS, for the request limit; address and browser of a session    | The limit until its next clean-up; an expired or signed-out session until the next sign-in at the latest |
| Backups                  | The database, sessions and rate limits left out, encrypted                                       | 90 days                                                                                                  |

Visitors of the public site never reach the API or the database, unless they follow the footer's Admin link. An e-mail somebody sends arrives in the Owner's mailbox, outside this system.
