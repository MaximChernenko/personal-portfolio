"use client";

// "What the states mean" (story 8.1; EXPERIENCE.md State explainer): a
// disclosure above the list, listing each Content State with its one-line
// explanation in persistent text. Visibility and removal statuses join it
// when their stories ship (D4 d).
import { CONTENT_STATES } from "@portfolio/contracts";
import { useId, useState } from "react";
import { StateChip } from "@/components/state-chip/StateChip";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import styles from "./StateExplainer.module.scss";

export function StateExplainer() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className={styles.explainer}>
      <h2 className={styles.title}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true" className={styles.marker}>
            {open ? "−" : "+"}
          </span>
          What the states mean
        </button>
      </h2>
      <dl id={panelId} hidden={!open} className={styles.list}>
        {CONTENT_STATES.map((state) => (
          <div key={state} className={styles.row}>
            <dt>
              <StateChip state={state} />
            </dt>
            <dd className={styles.explanation}>
              {CONTENT_STATE_TEXT[state].explanation}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
