"use client";

// The CMS session in React memory (story 8.1). The session itself lives only
// in the API's HttpOnly cookie; this context holds what `get-session` last
// said, nothing else, and nothing is written to localStorage, sessionStorage
// or a readable cookie. The initial `get-session` is the only global check:
// a 401 on an Owner request is reported by the page that made it, which
// calls `signedOut("expired")` when it wants the sign-in gate in place.
import {
  sessionResponseSchema,
  signOutResponseSchema,
  type SessionResponse,
} from "@portfolio/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, type ApiResult } from "./api";

export type OwnerSession = NonNullable<SessionResponse>;

/** Why the gate shows: a first visit, the Owner's sign-out, or a 401. */
export type SignedOutCause = "initial" | "signed-out" | "expired";

export type SessionState =
  | { readonly status: "loading" }
  /** `get-session` could not be answered: network, service or body. */
  | { readonly status: "unavailable" }
  | { readonly status: "signed-out"; readonly cause: SignedOutCause }
  | {
      readonly status: "signed-in";
      readonly session: OwnerSession;
      /** `true` right after the sign-in form, so the page can take focus. */
      readonly justSignedIn: boolean;
    };

/** A state `get-session` can answer with. */
export type ReadState = Exclude<SessionState, { status: "loading" }>;

/** The outcome of reading the session again. */
export type RefreshResult = ReadState["status"];

export interface SessionContextValue {
  readonly state: SessionState;
  /** Reads `get-session` again; `afterSignIn` marks a fresh sign-in. */
  refresh(afterSignIn?: boolean): Promise<RefreshResult>;
  /** A page saw a 401, or the session ended: show the gate in place. */
  signedOut(cause: SignedOutCause): void;
  /** `POST /api/auth/sign-out`; `false` when it failed and the session stays. */
  signOut(): Promise<boolean>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** The state a `get-session` answer leads to. */
export async function readSession(
  afterSignIn: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<ReadState> {
  const result = await apiRequest(
    {
      method: "GET",
      path: "/api/auth/get-session",
      schema: sessionResponseSchema,
    },
    fetchImpl,
  );
  if (result.kind !== "ok") return { status: "unavailable" };
  if (result.data === null) return { status: "signed-out", cause: "initial" };
  return {
    status: "signed-in",
    session: result.data,
    justSignedIn: afterSignIn,
  };
}

/**
 * Whether a sign-out result ended the session: a success, or a 401 (it had
 * already ended). Anything else keeps the session and the page says so.
 */
export function signOutEnded(result: ApiResult<unknown>): boolean {
  return result.kind === "ok" || result.kind === "unauthenticated";
}

/** `POST /api/auth/sign-out`, bodyless; whether the session ended. */
export async function requestSignOut(
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const result = await apiRequest(
    {
      method: "POST",
      path: "/api/auth/sign-out",
      schema: signOutResponseSchema,
    },
    fetchImpl,
  );
  return signOutEnded(result);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const refresh = useCallback(
    async (afterSignIn = false): Promise<RefreshResult> => {
      const next = await readSession(afterSignIn);
      setState(next);
      return next.status;
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void readSession(false).then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const signedOut = useCallback((cause: SignedOutCause) => {
    setState({ status: "signed-out", cause });
  }, []);

  const signOut = useCallback(async () => {
    if (!(await requestSignOut())) return false;
    setState({ status: "signed-out", cause: "signed-out" });
    return true;
  }, []);

  const value = useMemo(
    () => ({ state, refresh, signedOut, signOut }),
    [state, refresh, signedOut, signOut],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error("useSession outside SessionProvider");
  return value;
}
