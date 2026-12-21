import { Fragment } from "react";
import { clsx } from "clsx";
import { ExternalLink } from "#components/external-link";
import { TickScale } from "#components/tick-scale";
import styles from "./ContactPlate.module.scss";

export interface ContactPlateRow {
  /** Row key, e.g. "Email" (localized by the app). */
  key: string;
  /** `mailto:` or `https:` destination. */
  href: string;
  /** Visible link text, e.g. the address or `github.com/…`. */
  text: string;
}

export interface ContactPlateProps {
  /** Heading of the plate, e.g. "Contact". */
  heading: string;
  /** The heading's id, unique on the page. */
  headingId: string;
  /** Only rows the Owner supplied; never empty. */
  rows: readonly ContactPlateRow[];
  /** Visually hidden note on an `https:` link, e.g. "(opens in a new tab)". */
  newTab: string;
  /** Placement from the composition: margins and grid placement only. */
  className?: string;
}

// Lets a narrow plate wrap an email address before its "@" instead of
// mid-domain; overflow-wrap stays the last resort.
function breakBeforeAt(text: string) {
  return text.split(/(?=@)/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/**
 * The Contact plate (story 8.8; the Homepage and, story 13.2, the Profile
 * page): a label-mono heading beside a tick scale over a `surface-raised`
 * plate of 56px key-value rows, one key column sized to the longest key
 * (refinement 2026-12-20).
 */
export function ContactPlate({
  heading,
  headingId,
  rows,
  newTab,
  className,
}: ContactPlateProps) {
  return (
    <section
      className={clsx(styles.contact, className)}
      aria-labelledby={headingId}
    >
      <div className={styles.contactHead}>
        <h2 id={headingId} className={styles.contactHeading}>
          {heading}
        </h2>
        <TickScale variant="inline" className={styles.contactScale} />
      </div>
      <dl className={styles.plate}>
        {rows.map((row) => (
          <div key={row.href} className={styles.row}>
            <dt className={styles.key}>{row.key}</dt>
            <dd className={styles.value}>
              <ExternalLink
                className={styles.link}
                href={row.href}
                newTab={newTab}
              >
                {breakBeforeAt(row.text)}
              </ExternalLink>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
