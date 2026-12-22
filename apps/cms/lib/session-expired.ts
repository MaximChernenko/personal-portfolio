"use client";

// A 401 found deep inside a field (story 15.1: an image upload), told to the
// page that owns the session banner. The editors are far below their page and
// memoized, so this is a listener, not a prop through every field between.
import { useEffect, useRef } from "react";

const listeners = new Set<() => void>();

/** Tells the page that the session has expired. */
export function reportSessionExpired(): void {
  for (const listener of listeners) listener();
}

/** The page's own handling: its banner, and the focus on it. */
export function useSessionExpired(handler: () => void): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    const listener = () => latest.current();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}
