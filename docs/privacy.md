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

## The CV

The Owner's CV is personal data that is made public on purpose (story 20.3). While a Profile with a CV is published, anyone can download `/cv.pdf` from the public site and keep it.

- **What is in it is the Owner's to check** before publishing: a phone number, a home address, client names, and the PDF's own properties (author, title, the program that made it). The CMS says so beside the field and in Publish Review. Nothing here checks or changes a PDF: the CMS draws its first page in the Owner's browser and keeps nothing of it, the file is published byte for byte, and the release's scan for names that must not appear cannot read it either.
- **The original file name stays with the Owner.** The public file has a name made from the Owner's name.
- **It is not listed by search engines:** its own response says `noindex`, also after Launch.
- **Removing it** takes it off the site with the next deployment. Copies can stay in caches for up to about two weeks, in the encrypted backups for 90 days, and with everyone who downloaded it.

## On servers

| Who                      | What about a visitor                                                                             | How long                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Cloudflare (public site) | As the host, it handles the visitor's address and request. We collect and export no logs from it | As its own terms say                                                                                     |
| Google Cloud (CMS, API)  | Request logs of Cloud Run with address and browser. The API's own log lines hold neither         | 30 days                                                                                                  |
| PostgreSQL at Neon       | The address of whoever opens the CMS, for the request limit; address and browser of a session    | The limit until its next clean-up; an expired or signed-out session until the next sign-in at the latest |
| Backups                  | The database with every stored CV, sessions and rate limits left out, encrypted                  | 90 days                                                                                                  |

Visitors of the public site never reach the API or the database, unless they follow the footer's Admin link. An e-mail somebody sends arrives in the Owner's mailbox, outside this system.
