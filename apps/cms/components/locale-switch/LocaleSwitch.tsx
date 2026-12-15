// The EN / УКР switch of one localized field (story 8.3 UX upgrade): two
// toggle buttons (`aria-pressed`) in a group named after the field. It
// changes which locale's input the field shows, nothing else: no request,
// no reset, no dirty change. A locale with a validation error carries a
// mark and says so in its name, so an error in the hidden locale stays
// discoverable. Only the УКР token carries `lang="uk"`.
import type { Locale } from "@portfolio/contracts";
import { clsx } from "clsx";
import styles from "./LocaleSwitch.module.scss";

export const LOCALE_TOKEN: Readonly<Record<Locale, string>> = {
  en: "EN",
  uk: "УКР",
};

/** Draft copy: the extra words a locale button says when it has an error. */
export const LOCALE_HAS_ERROR = "has an error";

export interface LocaleSwitchProps {
  /** The field's name: the group reads "‹name› language". */
  readonly name: string;
  readonly value: Locale;
  onChange(locale: Locale): void;
  /** Locales whose input has a validation error. */
  readonly errors?: ReadonlySet<Locale>;
  readonly className?: string;
}

export function LocaleSwitch({
  name,
  value,
  onChange,
  errors,
  className,
}: LocaleSwitchProps) {
  return (
    <div
      role="group"
      aria-label={`${name} language`}
      className={clsx(styles.switch, className)}
    >
      {(["en", "uk"] as const).map((locale) => {
        const hasError = errors?.has(locale) === true;
        return (
          <button
            key={locale}
            type="button"
            aria-pressed={locale === value}
            // Starts with the visible token (WCAG 2.5.3).
            aria-label={
              hasError
                ? `${LOCALE_TOKEN[locale]}, ${LOCALE_HAS_ERROR}`
                : undefined
            }
            className={clsx(styles.option, hasError && styles.error)}
            onClick={() => onChange(locale)}
          >
            <span lang={locale === "uk" ? "uk" : undefined}>
              {LOCALE_TOKEN[locale]}
            </span>
            {hasError && (
              <span className={styles.mark} aria-hidden="true">
                !
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
