import { useCallback, useSyncExternalStore } from "react";

/** Where the CMS nav is a left column: `bp-max` (tokens). */
export const SIDEBAR_QUERY = "(min-width: 1280px)";

/** Whether a media query matches, live; `false` in the exported HTML. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
