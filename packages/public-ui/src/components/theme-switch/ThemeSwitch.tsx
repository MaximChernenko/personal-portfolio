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

// The glyphs (story 19.2), drawn as the plates are: straight edges and 45°
// cuts only. An octagonal sun with eight square rays; a crescent bitten out of
// the same octagon, with a square star on its point.
const SUN =
  "M8.34 6L11.66 6L14 8.34L14 11.66L11.66 14L8.34 14L6 11.66L6 8.34zM9.1 4L9.1 1L10.9 1L10.9 4zM13.75 4.98L15.3 3.42L16.58 4.7L15.02 6.25zM16 9.1L19 9.1L19 10.9L16 10.9zM15.02 13.75L16.58 15.3L15.3 16.58L13.75 15.02zM10.9 16L10.9 19L9.1 19L9.1 16zM6.25 15.02L4.7 16.58L3.42 15.3L4.98 13.75zM4 10.9L1 10.9L1 9.1L4 9.1zM4.98 6.25L3.42 4.7L4.7 3.42L6.25 4.98z";
const MOON =
  "M8.3 2.5H6.9L2.5 6.9v6.2l4.4 4.4h6.2l4.4-4.4v-1.4h-6L8.3 8.5zM14.1 3l2.6 2.6-2.6 2.6-2.6-2.6z";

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
      <path className={styles.sun} d={SUN} />
      <path className={styles.moon} d={MOON} />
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
