import { useCallback, useSyncExternalStore } from "react";

/** Where the CMS nav is a left column: `bp-max` (tokens). */
export const SIDEBAR_QUERY = "(min-width: 1280px)";

/** Where the editors' action bar fits its buttons on one row. */
export const BAR_ONE_ROW_QUERY = "(min-width: 40rem)";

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
