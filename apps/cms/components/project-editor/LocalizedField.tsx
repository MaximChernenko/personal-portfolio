"use client";

// One localized field (story 8.3 UX upgrade; replaces the side-by-side
// EN/УКР pair): the field's heading, an EN / УКР switch beside it, and one
// full-width input or rich-text editor for the chosen locale. Both locales'
// controls stay mounted (the hidden one `hidden`), so each keeps its value,
// caret and undo history; switching only shows the other one. The switch is
// this field's own; English is the default. The requirement text follows
// the shown locale (Publish requires English only), "Ukrainian missing"
// stays visible whichever locale is shown, and an error in the hidden
// locale is named under the control with a button that shows it.
//
// Story 13.1: also the Profile editor's, with its own id prefix and plain
// text (a line, or a text area for the introduction's paragraphs); the
// Project's rich-text fields are as before. Story 13.3: whether a field is
// rich text is the caller's `rich`, so an Experience summary has the same
// editor.
import type { Locale, RichText } from "@portfolio/contracts";
import { clsx } from "clsx";
import {
  LOCALE_TOKEN,
  LocaleSwitch,
} from "@/components/locale-switch/LocaleSwitch";
import { RichTextEditor } from "@/components/rich-text-editor/RichTextEditor";
import { richTextIsBlank } from "@/lib/project-form";
import { inputId, UKRAINIAN_MISSING } from "./EditorField";
import styles from "./ProjectEditor.module.scss";

const LOCALE_NAME: Readonly<Record<Locale, string>> = {
  en: "English",
  uk: "Ukrainian",
};

/** Draft copy: an error in the locale that is not shown. */
export const hiddenLocaleError = (locale: Locale, message: string) =>
  `${LOCALE_NAME[locale]}: ${message}`;
export const showLocale = (locale: Locale) => `Show ${LOCALE_NAME[locale]}`;

export interface LocalizedFieldProps {
  /** The field's name; its inputs are `‹field›-en` and `‹field›-uk`. */
  readonly field: string;
  /** The editor's id prefix (`inputId`); `project` by default. */
  readonly idPrefix?: string;
  /**
   * The control of a plain-text field: a line (default) or a text area.
   * Ignored when `rich`.
   */
  readonly multiline?: boolean;
  /**
   * A rich-text field: one rich-text editor per locale (the Project's
   * summary, role and key outcomes; story 13.3: an Experience summary).
   */
  readonly rich?: boolean;
  readonly name: string;
  /** Publish requires the English value. */
  readonly required: boolean;
  readonly tier: string;
  /**
   * An empty Tier-1 Ukrainian value is a missing translation (default);
   * `false` while the field itself is not in use (story 14.2).
   */
  readonly expectsUkrainian?: boolean;
  readonly hint?: string;
  readonly locale: Locale;
  onLocale(locale: Locale): void;
  /** The editor's form: each input's value by its key. */
  readonly form: Readonly<Record<string, unknown>>;
  readonly errors: ReadonlyMap<string, string>;
  onText(key: string, value: string): void;
  onRichText(key: string, value: RichText): void;
  /** Shows the other locale and focuses its control. */
  onReveal(field: string): void;
}

const localizedKey = (field: string, locale: Locale) => `${field}-${locale}`;

/** An input holds nothing but whitespace. */
function isBlankValue(value: unknown): boolean {
  return typeof value === "string"
    ? /^\s*$/u.test(value)
    : richTextIsBlank(value as RichText);
}

export function LocalizedField({
  field,
  idPrefix = "project",
  multiline = false,
  rich = false,
  name,
  required,
  tier,
  expectsUkrainian = true,
  hint,
  locale,
  onLocale,
  form,
  errors,
  onText,
  onRichText,
  onReveal,
}: LocalizedFieldProps) {
  const base = `${idPrefix}-${field}`;
  const labelId = `${base}-label`;
  const metaId = `${base}-meta`;
  const hintId = `${base}-hint`;
  const missingId = `${base}-missing`;
  const missing =
    expectsUkrainian &&
    tier.includes("Tier-1") &&
    isBlankValue(form[localizedKey(field, "uk")]);
  const errorLocales = new Set(
    (["en", "uk"] as const).filter((each) =>
      errors.has(localizedKey(field, each)),
    ),
  );
  const other: Locale = locale === "en" ? "uk" : "en";
  const otherKey = localizedKey(field, other);
  const otherError = errors.get(otherKey);
  const showsRequired = required && locale === "en";

  return (
    <div role="group" aria-labelledby={labelId} className={styles.localized}>
      <div className={styles.fieldHead}>
        {/* A pointer shortcut only: the controls carry their own names. */}
        <span
          id={labelId}
          className={styles.pairLegend}
          onClick={() =>
            document
              .getElementById(inputId(localizedKey(field, locale), idPrefix))
              ?.focus()
          }
        >
          {name}
        </span>
        <LocaleSwitch
          name={name}
          value={locale}
          onChange={onLocale}
          errors={errorLocales}
        />
      </div>
      <p id={metaId} className={styles.meta}>
        <span>{showsRequired ? "Required" : "Optional"}</span>
        <span className={styles.tier}>{tier}</span>
        {missing && (
          <span id={missingId} className={styles.missing}>
            {UKRAINIAN_MISSING}
          </span>
        )}
      </p>
      {hint !== undefined && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {(["en", "uk"] as const).map((each) => {
        const key = localizedKey(field, each);
        const id = inputId(key, idPrefix);
        const controlLabelId = `${id}-label`;
        const errorId = `${id}-error`;
        const error = errors.get(key);
        const describedBy = [
          metaId,
          hint !== undefined && hintId,
          missing && missingId,
          error !== undefined && errorId,
        ]
          .filter(Boolean)
          .join(" ");
        const lang = each === "uk" ? ("uk" as const) : undefined;
        const isRequired = required && each === "en";
        return (
          <div
            key={each}
            hidden={each !== locale}
            className={styles.localePane}
          >
            {/* The control's own name, "‹Field› EN" / "‹Field› УКР". */}
            <label
              id={controlLabelId}
              htmlFor={rich ? undefined : id}
              className={styles.visuallyHidden}
            >
              {name} <span lang={lang}>{LOCALE_TOKEN[each]}</span>
            </label>
            {rich ? (
              <RichTextEditor
                id={id}
                labelledBy={controlLabelId}
                describedBy={describedBy}
                lang={lang}
                invalid={error !== undefined}
                required={isRequired}
                toolbarLabel={`${name} ${LOCALE_TOKEN[each]} formatting`}
                value={form[key] as RichText}
                onChange={(value) => onRichText(key, value)}
              />
            ) : multiline ? (
              <div
                className={clsx(
                  styles.control,
                  error !== undefined && styles.invalid,
                )}
              >
                <textarea
                  id={id}
                  rows={8}
                  lang={lang}
                  aria-describedby={describedBy}
                  aria-invalid={error !== undefined ? true : undefined}
                  aria-required={isRequired ? true : undefined}
                  value={form[key] as string}
                  className={clsx(styles.input, styles.textarea)}
                  onChange={(event) => onText(key, event.target.value)}
                />
              </div>
            ) : (
              <div
                className={clsx(
                  styles.control,
                  error !== undefined && styles.invalid,
                )}
              >
                <input
                  id={id}
                  type="text"
                  autoComplete="off"
                  lang={lang}
                  aria-describedby={describedBy}
                  aria-invalid={error !== undefined ? true : undefined}
                  aria-required={isRequired ? true : undefined}
                  value={form[key] as string}
                  className={styles.input}
                  onChange={(event) => onText(key, event.target.value)}
                />
              </div>
            )}
            {error !== undefined && (
              <p id={errorId} className={styles.fieldError}>
                {error}
              </p>
            )}
          </div>
        );
      })}
      {otherError !== undefined && (
        <p className={styles.otherError}>
          <span>{hiddenLocaleError(other, otherError)}</span>{" "}
          <button
            type="button"
            className={styles.inlineButton}
            onClick={() => onReveal(otherKey)}
          >
            {showLocale(other)}
          </button>
        </p>
      )}
    </div>
  );
}
