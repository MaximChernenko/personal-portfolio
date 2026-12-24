"use client";

// The side of its trigger a menu, listbox or popover opened on, after any
// flip, for `motion.popup` (styles/_cms.scss `popover-surface`; story 17.2):
// it comes out of the trigger. Ariakit does the rest: it keeps the popup
// mounted while it fades away, and `inert` from the moment it closes.
import { useStoreState, type PopoverStore } from "@ariakit/react";

export function usePopupSide(store: PopoverStore | undefined): {
  readonly "data-side": string | undefined;
} {
  const placement = useStoreState(store, "currentPlacement");
  return { "data-side": placement?.split("-")[0] };
}
