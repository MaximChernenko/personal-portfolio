// An EN/УКР field pair (story 8.3; EXPERIENCE.md EN/УКР field pair): one
// group named by the field, two inputs headed EN and УКР, side by side from
// bp-wide and stacked below, so a missing translation stays visible. Only
// the УКР token and the Ukrainian input carry `lang="uk"`. Publish requires
// the English value only.
import type { LocalizedField, ProjectForm } from "@/lib/project-form";
import { EditorField } from "./EditorField";
import styles from "./ProjectEditor.module.scss";

export interface LocalePairProps {
  readonly field: LocalizedField;
  readonly name: string;
  /** Publish requires the English value. */
  readonly required: boolean;
  readonly tier: string;
  readonly hint?: string;
  readonly multiline: boolean;
  readonly form: ProjectForm;
  readonly errors: ReadonlyMap<string, string>;
  onChange(key: `${LocalizedField}-${"en" | "uk"}`, value: string): void;
}

export function LocalePair({
  field,
  name,
  required,
  tier,
  hint,
  multiline,
  form,
  errors,
  onChange,
}: LocalePairProps) {
  const en = `${field}-en` as const;
  const uk = `${field}-uk` as const;
  const control = multiline ? "textarea" : "input";
  return (
    <fieldset className={styles.pair}>
      <legend className={styles.pairLegend}>{name}</legend>
      <div className={styles.pairFields}>
        <EditorField
          field={en}
          label={
            <>
              <span className={styles.visuallyHidden}>{name} </span>
              <span className={styles.locale}>EN</span>
            </>
          }
          meta={{ requirement: required ? "Required" : "Optional", tier }}
          hint={hint}
          required={required}
          control={control}
          value={form[en]}
          onChange={(value) => onChange(en, value)}
          error={errors.get(en)}
        />
        <EditorField
          field={uk}
          label={
            <>
              <span className={styles.visuallyHidden}>{name} </span>
              <span lang="uk" className={styles.locale}>
                УКР
              </span>
            </>
          }
          meta={{ requirement: "Optional", tier }}
          hint={hint}
          control={control}
          lang="uk"
          missing={tier.includes("Tier-1") && form[uk].trim() === ""}
          value={form[uk]}
          onChange={(value) => onChange(uk, value)}
          error={errors.get(uk)}
        />
      </div>
    </fieldset>
  );
}
