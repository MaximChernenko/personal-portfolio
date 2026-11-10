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
}

export interface SiteFooterProps {
  contact?: SiteFooterContact;
}

/**
 * Site footer (DESIGN.md Footer): surface-chrome bar with a line-strong top
 * edge and a minor-tick row, holding the contact group that the header's
 * Contact link jumps to. Every link is a 44px target.
 */
export function SiteFooter({ contact }: SiteFooterProps) {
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
                <a className={styles.link} href={link.href}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </footer>
  );
}
