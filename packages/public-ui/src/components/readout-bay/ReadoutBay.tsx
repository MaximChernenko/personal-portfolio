import { clsx } from "clsx";
import { newTabAttributes } from "#components/level-nav";
import { TickScale } from "#components/tick-scale";
import styles from "./ReadoutBay.module.scss";

/** The width of the decorative timeline's coordinate space. */
export const READOUT_SCALE = 1000;

export interface ReadoutExperienceEntry {
  /** The role title, as the Owner wrote it. */
  role: string;
  /** The employer as the public site names it (Anonymized: the descriptor). */
  employer: string;
  /** The years, e.g. "2019 – 2024" or "2024 – present". */
  years: string;
  /**
   * The entry's span on the decorative bar, from 0 to `READOUT_SCALE`;
   * given for every entry when the bar is drawn.
   */
  bar?: { from: number; to: number; ongoing: boolean };
}

export interface ReadoutExperience {
  /** The key, e.g. "Experience". */
  key: string;
  /** The newest entries first; never empty. */
  entries: readonly ReadoutExperienceEntry[];
  /**
   * The bar's scale ends (the earliest start year and "present"), given
   * only with two or more entries: the bar is then drawn from bp-medium.
   */
  scale?: { start: string; end: string };
}

export interface ReadoutLink {
  href: string;
  label: string;
  /** The hidden note when it opens in a new tab (CMS Preview). */
  newTab?: string;
}

export interface ReadoutBayProps {
  /** The bay's name on its signal-plate tab, e.g. "Profile readout". */
  label: string;
  /** The values' language when it differs from the page's (a fallback). */
  lang?: string;
  /** Present only when the Profile has a primary expertise. */
  primaryExpertise?: { key: string; value: string };
  /** Present only when the Profile has Experience. */
  experience?: ReadoutExperience;
  /** "Full profile" (a decorative "→" follows), to the Profile page. */
  fullProfile: ReadoutLink;
}

const BAY_HEADING_ID = "readout-heading";

/**
 * The readout bay (story 13.2, D3; DESIGN.md Readout bay, V2 frames 02 and
 * 05a): a `surface-raised` plate docked under the title band, cut
 * bottom-right, with a 34px head (the signal-plate tab and a tick scale),
 * then a definition list of the Profile's published facts: primary
 * expertise and the newest Experience entries ("role · employer · years").
 * There is no Role cell: the title band carries the professional title.
 * From bp-medium, with two or more entries, a decorative `aria-hidden` bar
 * under each entry runs on one scale from the earliest start to now. Below
 * bp-wide the cells stack; from it they share one row. Values wrap, never
 * truncate. The composition omits the bay when it has no cell.
 */
export function ReadoutBay({
  label,
  lang,
  primaryExpertise,
  experience,
  fullProfile,
}: ReadoutBayProps) {
  const drawn = experience?.scale !== undefined;
  const both = primaryExpertise !== undefined && experience !== undefined;
  return (
    <section className={styles.bay} aria-labelledby={BAY_HEADING_ID}>
      <div className={styles.head}>
        <h2 id={BAY_HEADING_ID} className={styles.tab}>
          {label}
        </h2>
        <TickScale variant="inline" className={styles.headScale} />
      </div>
      <dl className={clsx(styles.cells, both && styles.row)}>
        {primaryExpertise !== undefined && (
          <div className={styles.cell}>
            <dt className={styles.key}>{primaryExpertise.key}</dt>
            <dd className={styles.value} lang={lang}>
              {primaryExpertise.value}
            </dd>
          </div>
        )}
        {experience !== undefined && (
          <div className={styles.cell}>
            <dt className={styles.key}>{experience.key}</dt>
            <dd className={styles.timeline}>
              <ol className={styles.entries}>
                {experience.entries.map((entry, index) => (
                  // Owner content may repeat an entry: keyed by place.
                  <li key={index} className={styles.entry}>
                    <p className={styles.entryText}>
                      {/* The content's language on the content only: the
                          years end in the page Locale's word for "present". */}
                      <span className={styles.role} lang={lang}>
                        {entry.role}
                      </span>
                      <span className={styles.separator}> · </span>
                      <span className={styles.employer} lang={lang}>
                        {entry.employer}
                      </span>
                      <span className={styles.separator}> · </span>
                      <span className={styles.years}>{entry.years}</span>
                    </p>
                    {drawn && entry.bar !== undefined && <Bar {...entry.bar} />}
                  </li>
                ))}
              </ol>
              {experience.scale !== undefined && (
                <div className={styles.scale} aria-hidden="true">
                  <TickScale variant="inline" className={styles.scaleTicks} />
                  <span className={styles.scaleLabels}>
                    <span>{experience.scale.start}</span>
                    <span>{experience.scale.end}</span>
                  </span>
                </div>
              )}
            </dd>
          </div>
        )}
      </dl>
      <p className={styles.foot}>
        <a
          className={styles.more}
          href={fullProfile.href}
          {...newTabAttributes(fullProfile.newTab !== undefined)}
        >
          {fullProfile.label}
          <span aria-hidden="true">{" →"}</span>
          {fullProfile.newTab !== undefined && (
            <span className="visually-hidden"> {fullProfile.newTab}</span>
          )}
        </a>
      </p>
    </section>
  );
}

/**
 * One entry's span on the shared scale: a `line` track and the span, solid
 * while ongoing, outlined once ended (V2 `.tlx-bar`). SVG presentation
 * attributes position it, so the static site's CSP (`style-src 'self'`)
 * needs no inline style. Decorative.
 */
function Bar({
  from,
  to,
  ongoing,
}: {
  from: number;
  to: number;
  ongoing: boolean;
}) {
  return (
    <svg
      className={styles.bar}
      viewBox={`0 0 ${READOUT_SCALE} 8`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        className={styles.track}
        x="0"
        y="3.5"
        width={READOUT_SCALE}
        height="1"
      />
      <rect
        className={ongoing ? styles.spanOngoing : styles.span}
        x={from}
        y="0.5"
        width={Math.max(to - from, 1)}
        height="7"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
