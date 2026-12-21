import { clsx } from "clsx";
import { LanguageTag } from "#components/language-availability-indicator";
import { newTabAttributes } from "#components/level-nav";
import styles from "./AdrSiblingNav.module.scss";

export interface AdrSiblingLink {
  /** What the slot is, e.g. "Next record"; shown without a link too. */
  key: string;
  /** Absent: no such record, shown as a dash. */
  link?: {
    href: string;
    title: string;
    lang: string;
    tag?: string;
    newTab?: string;
  };
}

export interface AdrSiblingNavProps {
  /** The landmark's name, e.g. "Decision records". */
  label: string;
  /** The place in the list, not the ADR's number, e.g. "2 of 3". */
  position: string;
  /**
   * Always the same three, so the columns never move: back to the Project,
   * then the previous and next ADRs by number.
   */
  links: readonly AdrSiblingLink[];
}

/**
 * The end of every Public ADR (DESIGN.md ADR sibling nav, story 14.2): back
 * to the Project, the neighbouring ADRs by title, and the ADR's place among
 * them. A neighbour that does not exist keeps its slot: its key and a muted
 * dash, as plain text.
 */
export function AdrSiblingNav({ label, position, links }: AdrSiblingNavProps) {
  return (
    <nav className={styles.nav} aria-label={label}>
      <p className={styles.position}>{position}</p>
      <ul className={styles.list}>
        {links.map(({ key, link }) => (
          <li key={key}>
            {link === undefined ? (
              <p className={clsx(styles.slot, styles.none)}>
                <span className={styles.key}>{key}</span>{" "}
                <span className={styles.title}>—</span>
              </p>
            ) : (
              <a
                className={clsx(styles.slot, styles.link)}
                href={link.href}
                {...newTabAttributes(link.newTab !== undefined)}
              >
                <span className={styles.key}>{key}</span>{" "}
                <span className={styles.title}>
                  <span lang={link.lang}>{link.title}</span>
                  {link.tag !== undefined && (
                    <>
                      {" "}
                      <LanguageTag text={link.tag} />
                    </>
                  )}
                  {link.newTab !== undefined && (
                    <span className="visually-hidden"> {link.newTab}</span>
                  )}
                </span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
