"use client";

// DO NOT MERGE: negative-CI verification for story 1.9. A client component
// importing @portfolio/contracts pulls zod into the browser bundle.
import { LOCALES } from "@portfolio/contracts";

export function PlantedLeaf() {
  return LOCALES.length === 0 ? <p>none</p> : null;
}
