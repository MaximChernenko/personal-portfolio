"use client";

// Unsaved-changes protection (story 8.3; EXPERIENCE.md "Editor: Unsaved",
// FR-25, plan D10). The editor reports whether it holds unsaved changes;
// while it does:
//
// - in-app ways out (the shell's links, the list's links, Sign out) ask
//   first, in the leave dialog: [Stay on page] / [Leave and lose changes];
// - reload, close and typed URLs get the browser's own `beforeunload`
//   warning, installed only while unsaved;
// - Back and Forward get the same dialog. A history entry of our own (the
//   sentinel, the editor's own URL) sits on top of the editor's entry, so a
//   Back lands on a page of ours first: the `popstate` listener (capture,
//   so it runs before the Next.js router's) stops the router, restores the
//   editor's URL with a new sentinel and asks. Stay keeps everything as it
//   is; Leave goes on to where Back was going, without a second prompt.
//
// The sentinel carries Next.js's own history state for the editor (`__NA`
// and the tree), so Next.js leaves it alone and a later traversal to it
// restores the editor. Once the editor is clean, a Back that leaves the
// sentinel passes through the editor's own entry, so no Back is wasted.
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { LeaveDialog } from "@/components/project-editor/LeaveDialog";

/** History-state keys of the editor's own entry and of its sentinel. */
const ENTRY_KEY = "cmsEditorEntry";
const SENTINEL_KEY = "cmsUnsavedSentinel";

type Leave = () => void | Promise<boolean | void>;

interface GuardValue {
  /** The editor's report; ignored once the Owner chose to leave. */
  report(dirty: boolean): void;
  /** Whether a way out needs the dialog now. */
  isDirty(): boolean;
  /** Opens the dialog; `leave` runs when the Owner leaves. */
  ask(leave: Leave): void;
  /** Whether the sentinel entry is the current history entry. */
  onSentinel(): boolean;
  setOnSentinel(on: boolean): void;
  /** The editor unmounted: nothing is guarded any more. */
  reset(): void;
}

const GuardContext = createContext<GuardValue | null>(null);

function useGuard(): GuardValue {
  const value = useContext(GuardContext);
  if (value === null) {
    throw new Error("unsaved guard outside UnsavedChangesProvider");
  }
  return value;
}

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const dirty = useRef(false);
  // Set once the Owner chose to leave: the editor's reports no longer count.
  const released = useRef(false);
  const sentinel = useRef(false);
  const [pending, setPending] = useState<{ leave: Leave } | null>(null);

  const value = useMemo<GuardValue>(
    () => ({
      report(next) {
        if (!released.current) dirty.current = next;
      },
      isDirty: () => dirty.current && !released.current,
      ask: (leave) => setPending({ leave }),
      onSentinel: () => sentinel.current,
      setOnSentinel(on) {
        sentinel.current = on;
      },
      reset() {
        dirty.current = false;
        released.current = false;
        sentinel.current = false;
      },
    }),
    [],
  );

  const stay = useCallback(() => setPending(null), []);
  const leave = useCallback(async () => {
    const action = pending?.leave;
    setPending(null);
    if (action === undefined) return;
    released.current = true;
    // A way out that failed (Sign out) leaves the editor guarded again.
    if ((await action()) === false) released.current = false;
  }, [pending]);

  return (
    <GuardContext value={value}>
      {children}
      <LeaveDialog open={pending !== null} onStay={stay} onLeave={leave} />
    </GuardContext>
  );
}

/** A plain left click: anything else (new tab, download) leaves nothing. */
function isPlainClick(event: MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * For the app's own links and actions: `onLinkClick` for a `next/link`
 * (asks first while unsaved), `leave` for an action such as Sign out.
 */
export function useLeaveGuard() {
  const guard = useGuard();
  const router = useRouter();

  const onLinkClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (!isPlainClick(event)) return;
      // From the sentinel, replace it: the editor's own entry stays below.
      const go = () =>
        guard.onSentinel() ? router.replace(href) : router.push(href);
      if (guard.isDirty()) {
        event.preventDefault();
        guard.ask(go);
      } else if (guard.onSentinel()) {
        event.preventDefault();
        go();
      }
    },
    [guard, router],
  );

  const leave = useCallback(
    async (action: () => Promise<boolean>): Promise<boolean> => {
      if (!guard.isDirty()) return action();
      guard.ask(action);
      return true;
    },
    [guard],
  );

  return { onLinkClick, leave };
}

/** History state without our keys: Next.js's own state for an entry. */
function ownState(state: unknown): Record<string, unknown> {
  const copy = { ...((state ?? {}) as Record<string, unknown>) };
  delete copy[ENTRY_KEY];
  delete copy[SENTINEL_KEY];
  return copy;
}

/**
 * The editor's side: reports `dirty`, warns on unload while unsaved, and
 * guards Back and Forward. `url` is the editor's current address (it gains
 * `?id=` once a new Project is created).
 */
export function useUnsavedChanges(dirty: boolean, url: string): void {
  const guard = useGuard();
  const router = useRouter();
  const urlRef = useRef(url);
  // Next.js's history state of the editor's entry, for the sentinel.
  const editorState = useRef<Record<string, unknown>>({});
  const token = useRef<string>("");

  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  useEffect(() => {
    guard.report(dirty);
  }, [guard, dirty]);

  // The browser's own warning for reload, close and typed URLs.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!guard.isDirty()) return;
      event.preventDefault();
      // Older engines show the prompt only for a set `returnValue`.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [guard, dirty]);

  // Marks the editor's own entry and listens for Back and Forward.
  useEffect(() => {
    token.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const mine = token.current;
    editorState.current = ownState(window.history.state);
    window.history.replaceState(
      { ...window.history.state, [ENTRY_KEY]: mine },
      "",
    );

    const pushSentinel = (state: Record<string, unknown>) => {
      window.history.pushState(
        { ...state, [SENTINEL_KEY]: mine },
        "",
        urlRef.current,
      );
      guard.setOnSentinel(true);
    };

    // Leave after Back: go on to where Back was going. With no such entry
    // (the editor opened the tab) the traversal does nothing, so leave to
    // the list instead: Leave always leaves, and never stays released on a
    // mounted editor.
    const leaveBack = (delta: number) =>
      new Promise<void>((resolve) => {
        let settled = false;
        const finish = (moved: boolean) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          window.removeEventListener("popstate", moved_);
          window.removeEventListener("pagehide", moved_);
          window.removeEventListener("beforeunload", moved_);
          if (!moved) router.replace("/projects/");
          resolve();
        };
        const moved_ = () => finish(true);
        window.addEventListener("popstate", moved_, { once: true });
        window.addEventListener("pagehide", moved_, { once: true });
        window.addEventListener("beforeunload", moved_, { once: true });
        const timer = window.setTimeout(() => finish(false), 500);
        window.history.go(delta);
      });

    const onPopState = (event: PopStateEvent) => {
      const state = (event.state ?? {}) as Record<string, unknown>;
      if (state[SENTINEL_KEY] === mine) {
        // Forward onto our sentinel: the editor is already showing.
        event.stopImmediatePropagation();
        guard.setOnSentinel(true);
        return;
      }
      if (!guard.onSentinel()) return;
      guard.setOnSentinel(false);
      const onEditorEntry = state[ENTRY_KEY] === mine;
      if (!guard.isDirty()) {
        // Clean: the editor's own entry is not a stop of its own.
        if (onEditorEntry) {
          event.stopImmediatePropagation();
          window.history.back();
        }
        return;
      }
      event.stopImmediatePropagation();
      pushSentinel(onEditorEntry ? ownState(state) : editorState.current);
      guard.ask(() => leaveBack(onEditorEntry ? -2 : -1));
    };

    window.addEventListener("popstate", onPopState, { capture: true });
    return () => {
      window.removeEventListener("popstate", onPopState, { capture: true });
      guard.reset();
    };
  }, [guard, router]);

  // The sentinel goes on top when the first unsaved change appears.
  useEffect(() => {
    if (!dirty || guard.onSentinel()) return;
    editorState.current = ownState(window.history.state);
    window.history.pushState(
      { ...editorState.current, [SENTINEL_KEY]: token.current },
      "",
      urlRef.current,
    );
    guard.setOnSentinel(true);
  }, [guard, dirty]);
}
