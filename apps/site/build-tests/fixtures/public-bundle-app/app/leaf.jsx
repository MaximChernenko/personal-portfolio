"use client";

import clsx from "clsx";

// The clean client leaf: React and an allowlisted package only. Planted cases
// replace this file.
export function Leaf() {
  return <p className={clsx("leaf", true && "on")}>Leaf</p>;
}
