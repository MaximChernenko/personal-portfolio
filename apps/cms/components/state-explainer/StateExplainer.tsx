"use client";

// "What the states mean" (story 8.1; EXPERIENCE.md State explainer): a
// disclosure above the list, listing each Content State with its one-line
// explanation in persistent text, then (story 9.12) each publication
// visibility status with its explanation. Removal statuses join it with
// Unpublish (12.1).
import { CONTENT_STATES, VISIBILITY_STATUSES } from "@portfolio/contracts";
import { useId, useState } from "react";
import { StateChip, VisibilityChip } from "@/components/state-chip/StateChip";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import { LIVE_EXPLANATION, VISIBILITY_EXPLANATION } from "@/lib/publish-flow";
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
        {VISIBILITY_STATUSES.map((status) => (
          <div key={status} className={styles.row}>
            <dt>
              <VisibilityChip status={status} />
            </dt>
            <dd className={styles.explanation}>
              {status === "live"
                ? LIVE_EXPLANATION
                : VISIBILITY_EXPLANATION[status]}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
