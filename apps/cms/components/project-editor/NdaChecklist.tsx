// The NDA-safe Publishing Checklist inside Publish Review (story 16.1;
// EXPERIENCE.md NDA checklist, DESIGN.md `nda-checklist`; FR-36): a fieldset
// of the eight items as separate checkboxes, with no "check all", why it is
// shown, its progress (the only live text), and what it does not replace.
// After an attempt with items open, each open one is marked invalid and
// described by how many are left. Its state is Publish Review's.
import { NDA_CHECKLIST, type NdaReview } from "@portfolio/contracts";
import { Checkbox } from "@/components/checkbox/Checkbox";
import {
  incompleteText,
  NDA_COPY,
  openItems,
  progressText,
} from "@/lib/publish-flow";
import styles from "./NdaChecklist.module.scss";

export interface NdaChecklistProps {
  /** Prefix of the items' ids; `itemInputId` makes one. */
  readonly idPrefix: string;
  readonly review: Extract<NdaReview, "content" | "previous_version">;
  readonly ticked: readonly string[];
  /** Publish was pressed with items open. */
  readonly attempted: boolean;
  onTick(item: string, checked: boolean): void;
}

/** The DOM id of one item's checkbox. */
export const itemInputId = (idPrefix: string, item: string) =>
  `${idPrefix}-${item}`;

/** The DOM id of "N of 8 confirmed", which describes the confirm button. */
export const progressId = (idPrefix: string) => `${idPrefix}-progress`;

export function NdaChecklist({
  idPrefix,
  review,
  ticked,
  attempted,
  onTick,
}: NdaChecklistProps) {
  const open = openItems(ticked);
  const whyId = `${idPrefix}-why`;
  const leftId = `${idPrefix}-left`;
  return (
    <fieldset className={styles.checklist} aria-describedby={whyId}>
      <legend className={styles.title}>{NDA_COPY.title}</legend>
      <p id={whyId}>{NDA_COPY.why[review]}</p>
      <ul className={styles.items}>
        {NDA_CHECKLIST.map(({ id, text }) => {
          const invalid = attempted && open.includes(id);
          return (
            <li key={id}>
              <Checkbox
                id={itemInputId(idPrefix, id)}
                checked={ticked.includes(id)}
                invalid={invalid}
                describedBy={invalid ? leftId : undefined}
                plain
                className={styles.item}
                onChange={(checked) => onTick(id, checked)}
              >
                {text}
              </Checkbox>
            </li>
          );
        })}
      </ul>
      <div className={styles.progressRow}>
        <p
          id={progressId(idPrefix)}
          aria-live="polite"
          className={styles.progress}
        >
          {progressText(ticked)}
        </p>
        {/* Always in the DOM: the open items point at it. */}
        <p id={leftId} className={styles.left}>
          {attempted && open.length > 0 ? incompleteText(open.length) : ""}
        </p>
      </div>
      <p className={styles.disclaimer}>{NDA_COPY.disclaimer}</p>
    </fieldset>
  );
}
