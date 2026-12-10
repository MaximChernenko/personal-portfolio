"use client";
// Full reload on a chunk-load error (story 9.15, AD-12 version skew): every
// deploy-site run deletes the superseded deployments, so a page opened before
// a release can ask for a hashed `/_next/static/` file that no longer exists.
// The browser then reloads the current URL once, getting the new release's
// HTML and files, instead of leaving a broken client navigation. A client
// island that renders nothing: it listens for a failed `/_next/static/`
// script or stylesheet element and for a rejected dynamic chunk import. A
// second failure on the same path within RELOAD_GUARD_MS does not reload
// again, so a genuinely missing file cannot cause a reload loop. Only React:
// no contracts runtime code reaches the browser.
import { useEffect } from "react";

/** Session storage key of the last chunk reload: `<path> <epoch ms>`. */
export const RELOAD_KEY = "chunk-reload";
export const RELOAD_GUARD_MS = 10_000;

const STATIC_PREFIX = "/_next/static/";
const CHUNK_MESSAGE =
  /Loading (CSS )?chunk|Failed to load chunk|Importing a module script failed|error loading dynamically imported module|Failed to fetch dynamically imported module/i;

/** Whether a rejection reason is a failed chunk load. */
export function isChunkLoadReason(reason: unknown): boolean {
  if (typeof reason !== "object" || reason === null) return false;
  const { name, message } = reason as { name?: unknown; message?: unknown };
  return (
    name === "ChunkLoadError" ||
    (typeof message === "string" && CHUNK_MESSAGE.test(message))
  );
}

/** Whether an error event's target is one of this site's static files. */
export function isStaticAssetUrl(url: string, origin: string): boolean {
  try {
    const parsed = new URL(url, origin);
    return (
      parsed.origin === origin && parsed.pathname.startsWith(STATIC_PREFIX)
    );
  } catch {
    return false;
  }
}

/**
 * Whether to reload `path` now, given the stored last reload: not when the
 * same path was reloaded for this reason less than RELOAD_GUARD_MS ago.
 */
export function shouldReload(
  stored: string | null,
  path: string,
  now: number,
): boolean {
  if (stored === null) return true;
  const space = stored.lastIndexOf(" ");
  const lastPath = stored.slice(0, space);
  const at = Number(stored.slice(space + 1));
  return !(
    lastPath === path &&
    Number.isFinite(at) &&
    now - at < RELOAD_GUARD_MS
  );
}

function reload(): void {
  const path = window.location.pathname;
  const now = Date.now();
  try {
    if (!shouldReload(window.sessionStorage.getItem(RELOAD_KEY), path, now)) {
      return;
    }
    window.sessionStorage.setItem(RELOAD_KEY, `${path} ${now}`);
  } catch {
    // Without storage there is no loop guard: do not reload.
    return;
  }
  window.location.reload();
}

function onError(event: Event): void {
  const target = event.target;
  const url =
    target instanceof HTMLScriptElement
      ? target.src
      : target instanceof HTMLLinkElement && target.rel === "stylesheet"
        ? target.href
        : null;
  if (url !== null && isStaticAssetUrl(url, window.location.origin)) reload();
}

function onRejection(event: PromiseRejectionEvent): void {
  if (isChunkLoadReason(event.reason)) reload();
}

export function ChunkReload(): null {
  useEffect(() => {
    // Resource errors do not bubble: listen in the capture phase.
    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
