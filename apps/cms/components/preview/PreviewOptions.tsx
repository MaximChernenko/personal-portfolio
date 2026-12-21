"use client";

// The Preview bar's view options (story 17.1; EXPERIENCE.md Preview bar):
// the previewed page's Theme and Language, two groups of toggle buttons.
// They only change the Preview's address, so nothing is fetched again, and
// they never read or write the CMS's own theme.
import type { Locale } from "@portfolio/contracts";
import type { Theme } from "@portfolio/public-ui/theme";
import { useId, type ReactNode } from "react";
import { LOCALE_TOKEN } from "@/components/locale-switch/LocaleSwitch";
import { PREVIEW_COPY, type PreviewView } from "@/lib/preview";
import styles from "./Preview.module.scss";

export interface PreviewOptionsProps {
  readonly view: PreviewView;
  readonly onChange: (view: PreviewView) => void;
}

export function PreviewOptions({ view, onChange }: PreviewOptionsProps) {
  const theme = (value: Theme) => (
    <button
      type="button"
      className={styles.option}
      aria-pressed={view.theme === value}
      onClick={() => onChange({ ...view, theme: value })}
    >
      {PREVIEW_COPY.themes[value]}
    </button>
  );
  const language = (value: Locale) => (
    <button
      type="button"
      className={styles.option}
      aria-pressed={view.locale === value}
      lang={value === "uk" ? "uk" : undefined}
      onClick={() => onChange({ ...view, locale: value })}
    >
      {LOCALE_TOKEN[value]}
    </button>
  );
  return (
    <>
      <OptionGroup label={PREVIEW_COPY.theme}>
        {theme("dark")}
        {theme("light")}
      </OptionGroup>
      <OptionGroup label={PREVIEW_COPY.language}>
        {language("en")}
        {language("uk")}
      </OptionGroup>
    </>
  );
}

function OptionGroup({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={styles.group}>
      <span id={id} className={styles.groupLabel}>
        {label}
      </span>
      {children}
    </div>
  );
}
