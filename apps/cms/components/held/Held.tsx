"use client";

// Content that keeps its last drawing while `held` (story 17.2): a dialog's,
// from its closing until the next opening. Closing often changes what the
// dialog says (its request succeeded, its checklist starts over), which must
// not flash up while it fades away.
import { memo, type ReactNode } from "react";

export const Held = memo(
  function Held({
    children,
  }: {
    readonly held: boolean;
    readonly children: ReactNode;
  }) {
    return children;
  },
  (_before, { held }) => held,
);
