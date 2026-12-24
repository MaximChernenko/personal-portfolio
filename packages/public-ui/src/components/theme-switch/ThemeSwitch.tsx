"use client";

// The Theme switch (story 17.1; DESIGN.md and EXPERIENCE.md Theme switch):
// a toggle button with a fixed name ("Dark theme") and `aria-pressed`, one
// component for the public header and the CMS. It switches the page's theme,
// or the one a `ThemeProvider` supplies (CMS Preview). Its look follows the
// theme through CSS, so it is right before hydration, when `aria-pressed`
// still has the static page's value. No motion (M0).
import type { ReactNode } from "react";
import { clsx } from "clsx";
import { useTheme } from "#theme";
import styles from "./ThemeSwitch.module.scss";

export interface ThemeSwitchProps {
  /** The fixed name, in the page's language: "Dark theme". */
  label: string;
  /**
   * `plate` (default): the public header's 44px chamfered control.
   * `tile`: a 28px plate inside a plain 44px target, for the CMS navigation;
   * the host's `className` lays the target out.
   */
  appearance?: "plate" | "tile";
  className?: string;
  /** The label's class; visually hidden when absent. */
  labelClassName?: string;
  /** More of the name, after the label. */
  children?: ReactNode;
}

export function ThemeSwitch({
  label,
  appearance = "plate",
  className,
  labelClassName = "visually-hidden",
  children,
}: ThemeSwitchProps) {
  const { theme, setTheme } = useTheme();
  const glyph = (
    <svg
      className={styles.glyph}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      <circle className={styles.ring} cx="10" cy="10" r="7" />
      <path className={styles.lightHalf} d="M10 3a7 7 0 0 0 0 14z" />
      <path className={styles.darkHalf} d="M10 3a7 7 0 0 1 0 14z" />
    </svg>
  );
  return (
    <button
      type="button"
      className={clsx(
        styles.switch,
        appearance === "plate" && styles.plate,
        className,
      )}
      aria-pressed={theme === "dark"}
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      {appearance === "tile" ? (
        <span className={styles.tile}>{glyph}</span>
      ) : (
        glyph
      )}
      <span className={labelClassName}>{label}</span>
      {children}
    </button>
  );
}

/** What the switch does now, in words: the theme it leads to. */
export function ThemeAction({
  toLight,
  toDark,
}: {
  /** E.g. "Switch to light theme", while Dark is shown. */
  toLight: string;
  toDark: string;
}) {
  return useTheme().theme === "dark" ? toLight : toDark;
}
