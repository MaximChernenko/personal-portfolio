"use client";

// One section of an editor's form (refinement 2026-12-22): a named region
// that the section navigation lists while it is on the page.
import { clsx } from "clsx";
import { useEffect, useRef, type ReactNode } from "react";
import { registerSection } from "@/lib/editor-sections";
import styles from "./SectionNav.module.scss";

export interface EditorSectionProps {
  /** A stable element id, unique on the page. */
  readonly id: string;
  /** Its name in the navigation: its heading's text, when it has one. */
  readonly name: string;
  /** The id of its visible heading; without one, `name` names the region. */
  readonly headingId?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

export function EditorSection({
  id,
  name,
  headingId,
  className,
  children,
}: EditorSectionProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(
    () => registerSection({ id, name, element: ref.current! }),
    [id, name],
  );
  return (
    <section
      ref={ref}
      id={id}
      aria-label={headingId === undefined ? name : undefined}
      aria-labelledby={headingId}
      className={clsx(styles.section, className)}
    >
      {children}
    </section>
  );
}
