import type { RichText } from "@portfolio/contracts";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import styles from "./ProjectPage.module.scss";

export interface ProjectPageLabels {
  /** Section heading, e.g. "Summary" (localized by the app). */
  summary: string;
  role: string;
  keyOutcomes: string;
}

export interface ProjectPageProps {
  /** The Project title: the page's H1. */
  title: string;
  summary: RichText;
  role: RichText;
  keyOutcomes: RichText;
  labels: ProjectPageLabels;
}

/**
 * Rich text as React text nodes: one paragraph per non-empty paragraph node;
 * an empty paragraph (`{ "type": "paragraph" }`) renders nothing.
 */
function RichTextBody({ doc }: { doc: RichText }) {
  return doc.content.map((paragraph, index) =>
    paragraph.content ? (
      <p key={index} className={styles.paragraph}>
        {paragraph.content.map((node) => node.text).join("")}
      </p>
    ) : null,
  );
}

/**
 * The tracer Project page (story 6.1): H1 title, then one section each for
 * summary, role and key outcomes, from one Locale of a Project render model.
 * Rendered between the persistent header and footer of the app layout. The
 * slim title band, Evidence Label, technologies, period and the final order
 * arrive with the full composition (6.5).
 */
export function ProjectPage({
  title,
  summary,
  role,
  keyOutcomes,
  labels,
}: ProjectPageProps) {
  const sections = [
    { id: "project-summary", heading: labels.summary, body: summary },
    { id: "project-role", heading: labels.role, body: role },
    {
      id: "project-key-outcomes",
      heading: labels.keyOutcomes,
      body: keyOutcomes,
    },
  ];

  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
      <div className={styles.column}>
        <h1 className={styles.title}>{title}</h1>
        {sections.map(({ id, heading, body }) => (
          <section
            key={id}
            className={styles.section}
            aria-labelledby={`${id}-heading`}
          >
            <h2 id={`${id}-heading`} className={styles.heading}>
              {heading}
            </h2>
            <RichTextBody doc={body} />
          </section>
        ))}
      </div>
    </main>
  );
}
