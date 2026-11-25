"use client";

import { useEffect } from "react";

// Proves Next's inline bootstrap and flight scripts ran: hydration only
// happens when they were allowed by the CSP under test.
export function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "1";
  }, []);
  return null;
}
