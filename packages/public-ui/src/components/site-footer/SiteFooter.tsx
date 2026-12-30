import { ExternalLink } from "#components/external-link";
import { newTabAttributes } from "#components/level-nav";
import styles from "./SiteFooter.module.scss";

export interface SiteFooterLink {
  /** Visible link text, e.g. "Email" (localized by the app). */
  label: string;
  /** `mailto:` or `https:` destination. */
  href: string;
}

export interface SiteFooterContact {
  /** Fragment target of the header's Contact link, e.g. "contact". */
  id: string;
  /** Group key, e.g. "Contact". */
  label: string;
  /** Only links the Owner supplied; the group is omitted when empty. */
  links: readonly SiteFooterLink[];
  /** Visually hidden note on an `https:` link, e.g. "(opens in a new tab)". */
  newTab: string;
}

/** The understated link to the CMS; it opens in a new tab. */
export interface SiteFooterAdminLink {
  /** The environment's CMS URL (absolute). */
  href: string;
  /** Visible text, e.g. "Admin" (localized by the app). */
  label: string;
  /** Visually hidden note, e.g. "(opens in a new tab)" (localized). */
  newTab: string;
}

/** The link to the accessibility statement (FR-43), on every page. */
export interface SiteFooterStatementLink {
  href: string;
  /** Visible text, e.g. "Accessibility" (localized by the app). */
  label: string;
  /** In CMS Preview the page is on the live site: a new tab, and this note. */
  newTab?: string;
}

export interface SiteFooterProps {
  contact?: SiteFooterContact;
  accessibility: SiteFooterStatementLink;
  /** Omitted when the build has no CMS URL: then there is no link. */
  admin?: SiteFooterAdminLink;
}

/**
 * Site footer (DESIGN.md Footer): surface-chrome bar with a line-strong top
 * edge and a minor-tick row, holding the contact group that the header's
 * Contact link jumps to, then two understated links in ink-muted: the
 * accessibility statement and (when configured) Admin, to the CMS. Every link
 * is a 32px target, the footer's exception to 44px; links to other websites open in a new tab (ExternalLink),
 * `mailto:` links do not.
 */
export function SiteFooter({ contact, accessibility, admin }: SiteFooterProps) {
  const labelId = contact ? `${contact.id}-label` : undefined;

  return (
    <footer className={styles.footer}>
      {contact && contact.links.length > 0 && (
        <div id={contact.id} className={styles.contact}>
          <p id={labelId} className={styles.key}>
            {contact.label}
          </p>
          <ul className={styles.links} aria-labelledby={labelId}>
            {contact.links.map((link) => (
              <li key={link.href}>
                <ExternalLink
                  className={styles.link}
                  href={link.href}
                  newTab={contact.newTab}
                >
                  {link.label}
                </ExternalLink>
              </li>
            ))}
          </ul>
        </div>
      )}
      <a
        className={styles.quiet}
        href={accessibility.href}
        {...newTabAttributes(accessibility.newTab !== undefined)}
      >
        {accessibility.label}
        {accessibility.newTab !== undefined && (
          <span className="visually-hidden"> {accessibility.newTab}</span>
        )}
      </a>
      {admin && (
        <ExternalLink
          className={styles.quiet}
          href={admin.href}
          newTab={admin.newTab}
        >
          {admin.label}
        </ExternalLink>
      )}
    </footer>
  );
}
