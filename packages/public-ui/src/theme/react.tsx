"use client";

// React's side of the theme store (story 17.1): the hook the Theme switch
// uses, the island that keeps every page following the store, and the
// context CMS Preview provides so the previewed header's switch controls the
// previewed theme and never the CMS's own.
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import {
  chooseTheme,
  DEFAULT_THEME,
  pageTheme,
  subscribeTheme,
  type Theme,
} from "./store";

export interface ThemeControl {
  readonly theme: Theme;
  readonly setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeControl | null>(null);

export interface ThemeProviderProps extends ThemeControl {
  readonly children: ReactNode;
}

/** A theme of its own for the switches inside it, apart from the page's. */
export function ThemeProvider({
  theme,
  setTheme,
  children,
}: ThemeProviderProps) {
  return <ThemeContext value={{ theme, setTheme }}>{children}</ThemeContext>;
}

/** The nearest provided theme, otherwise the page's. */
export function useTheme(): ThemeControl {
  const provided = useContext(ThemeContext);
  // Static HTML cannot know the theme: it is corrected right after hydration.
  const theme = useSyncExternalStore(
    subscribeTheme,
    pageTheme,
    () => DEFAULT_THEME,
  );
  return provided ?? { theme, setTheme: chooseTheme };
}

const ignore = () => undefined;

/**
 * Renders nothing: keeps the page following the system, other tabs and Back
 * even where no switch is shown (the CMS's sign-in). Once per document.
 */
export function ThemeSync(): null {
  useEffect(() => subscribeTheme(ignore), []);
  return null;
}
