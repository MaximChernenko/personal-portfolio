// Disposable SP-A3 harness: HTTP client, cookie jar, TOTP codes, backup-code
// fetch and observed-outcome probes. Success is judged only from the
// database plus an authenticated get-session, never from a status code.
import { createHmac } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Kysely } from "kysely";
import { BASE_PATH, GATE_HEADER, PAIR_HEADER, type Auth } from "./app.ts";

export const PLAIN_SESSION_COOKIE = "better-auth.session_token";
export const SECURE_SESSION_COOKIE = "__Secure-better-auth.session_token";

// ---------------------------------------------------------------------------
// Cookie jar.

export class Jar {
  readonly #cookies = new Map<string, string>();

  clone(): Jar {
    const copy = new Jar();
    for (const [k, v] of this.#cookies) copy.set(k, v);
    return copy;
  }

  set(name: string, value: string): void {
    this.#cookies.set(name, value);
  }

  get(name: string): string | undefined {
    return this.#cookies.get(name);
  }

  delete(name: string): void {
    this.#cookies.delete(name);
  }

  names(): string[] {
    return [...this.#cookies.keys()];
  }

  header(): string | undefined {
    if (this.#cookies.size === 0) return undefined;
    return [...this.#cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  absorb(setCookies: readonly string[]): void {
    for (const line of setCookies) {
      const [pair, ...attrs] = line.split(";");
      const eq = pair!.indexOf("=");
      const name = pair!.slice(0, eq).trim();
      const value = pair!.slice(eq + 1).trim();
      const expired = attrs.some((a) => {
        const [k, v] = a.trim().split("=");
        const key = k!.toLowerCase();
        if (key === "max-age") return Number(v) <= 0;
        if (key === "expires") return new Date(v!).getTime() <= Date.now();
        return false;
      });
      if (expired || value === "") this.#cookies.delete(name);
      else this.#cookies.set(name, value);
    }
  }

  /** The unsigned token part of a signed session cookie (never logged). */
  sessionToken(name = PLAIN_SESSION_COOKIE): string | undefined {
    const raw = this.#cookies.get(name);
    if (raw === undefined) return undefined;
    const decoded = decodeURIComponent(raw);
    const dot = decoded.lastIndexOf(".");
    return dot > 0 ? decoded.slice(0, dot) : undefined;
  }
}

// ---------------------------------------------------------------------------
// HTTP.

export interface Reply {
  readonly status: number;
  readonly gate: "deny" | "allow" | null;
  readonly code: string | null;
  readonly json: unknown;
  readonly setCookies: readonly string[];
}

export interface RequestOptions {
  readonly jar?: Jar;
  readonly body?: unknown;
  readonly rawBody?: string;
  readonly headers?: Record<string, string>;
  readonly origin?: string | null;
  readonly absorb?: boolean;
}

export class Client {
  readonly base: string;
  readonly origin: string;

  constructor(base: string, origin: string) {
    this.base = base;
    this.origin = origin;
  }

  async send(method: string, path: string, options: RequestOptions = {}): Promise<Reply> {
    const headers: Record<string, string> = { ...options.headers };
    const cookie = options.jar?.header();
    if (cookie !== undefined && headers.cookie === undefined) headers.cookie = cookie;
    if (options.origin !== null) headers.origin ??= options.origin ?? this.origin;
    let body: string | undefined;
    if (options.rawBody !== undefined) body = options.rawBody;
    else if (options.body !== undefined) body = JSON.stringify(options.body);
    if (body !== undefined) headers["content-type"] ??= "application/json";
    const response = await fetch(`${this.base}${path}`, { method, headers, body, redirect: "manual" });
    const text = await response.text();
    let json: unknown = null;
    try {
      json = text.length > 0 ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    const setCookies = response.headers.getSetCookie();
    if (options.jar && options.absorb !== false) options.jar.absorb(setCookies);
    const gateHeader = response.headers.get(GATE_HEADER);
    const code =
      json !== null && typeof json === "object" && typeof (json as { code?: unknown }).code === "string"
        ? (json as { code: string }).code
        : null;
    return {
      status: response.status,
      gate: gateHeader === "deny" ? "deny" : gateHeader === "allow" ? "allow" : null,
      code,
      json,
      setCookies,
    };
  }

  auth(method: string, path: string, options: RequestOptions = {}): Promise<Reply> {
    return this.send(method, `${BASE_PATH}${path}`, options);
  }

  signIn(jar: Jar, email: string, password: string, extraHeaders: Record<string, string> = {}): Promise<Reply> {
    return this.auth("POST", "/sign-in/email", { jar, body: { email, password }, headers: extraHeaders });
  }

  verifyTotp(jar: Jar, code: string, pair?: string, extra: Record<string, unknown> = {}): Promise<Reply> {
    return this.auth("POST", "/two-factor/verify-totp", {
      jar,
      body: { code, ...extra },
      headers: pair === undefined ? {} : { [PAIR_HEADER]: pair },
    });
  }

  verifyBackupCode(jar: Jar, code: string, pair?: string, extra: Record<string, unknown> = {}): Promise<Reply> {
    return this.auth("POST", "/two-factor/verify-backup-code", {
      jar,
      body: { code, ...extra },
      headers: pair === undefined ? {} : { [PAIR_HEADER]: pair },
    });
  }
}

// ---------------------------------------------------------------------------
// TOTP (RFC 6238, SHA-1, 30 s, 6 digits), written independently of the
// system under test.

export function secretFromTotpUri(uri: string): Buffer {
  const secret = new URL(uri).searchParams.get("secret");
  if (!secret) throw new Error("TOTP URI without secret");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) {
    const v = alphabet.indexOf(ch);
    if (v < 0) throw new Error("invalid base32");
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totpAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const value =
    (((mac[offset]! & 0x7f) << 24) |
      (mac[offset + 1]! << 16) |
      (mac[offset + 2]! << 8) |
      mac[offset + 3]!) %
    1_000_000;
  return value.toString().padStart(6, "0");
}

export const STEP_MS = 30_000;

/**
 * Hands out each TOTP step's code at most once, only T or T+1, and only while
 * at least `marginMs` of its ±1 validity window remains.
 */
export class CodeClock {
  readonly #secret: Buffer;
  readonly #marginMs: number;
  #lastStep = -1;
  issued = 0;

  constructor(secret: Buffer, marginMs = 5_000) {
    this.#secret = secret;
    this.#marginMs = marginMs;
  }

  async next(): Promise<string> {
    for (;;) {
      const nowMs = Date.now();
      const current = Math.floor(nowMs / STEP_MS);
      for (const step of [current, current + 1]) {
        if (step <= this.#lastStep) continue;
        const validUntil = (step + 2) * STEP_MS;
        if (validUntil - nowMs < this.#marginMs) continue;
        this.#lastStep = step;
        this.issued += 1;
        return totpAt(this.#secret, step);
      }
      await sleep((current + 1) * STEP_MS - nowMs + 50);
    }
  }
}

// ---------------------------------------------------------------------------
// Observed-outcome probes.

export async function sessionByToken(
  db: Kysely<any>,
  token: string | undefined,
): Promise<{ id: string; userId: string } | undefined> {
  if (token === undefined) return undefined;
  return db
    .selectFrom("session")
    .select(["id", "userId"])
    .where("token", "=", token)
    .executeTakeFirst();
}

export async function contextOf(db: Kysely<any>, sessionId: string | undefined): Promise<string | null> {
  if (sessionId === undefined) return null;
  const row = await db
    .selectFrom("session_security_context")
    .select("context")
    .where("session_id", "=", sessionId)
    .executeTakeFirst();
  return row?.context ?? null;
}

export interface SessionOutcome {
  /** A session row exists for the cookie's token. */
  readonly sessionRow: boolean;
  /** Its context row, if any. */
  readonly context: string | null;
  /** get-session with the returned cookie resolves the expected user. */
  readonly authenticates: boolean;
  readonly sessionId: string | undefined;
}

/** Judges a jar's session cookie from the database and an authenticated get-session. */
export async function observeSession(
  db: Kysely<any>,
  client: Client,
  jar: Jar,
  userId: string,
  cookieName = PLAIN_SESSION_COOKIE,
): Promise<SessionOutcome> {
  const row = await sessionByToken(db, jar.sessionToken(cookieName));
  const context = await contextOf(db, row?.id);
  let authenticates = false;
  if (row) {
    const reply = await client.auth("GET", "/get-session", { jar, absorb: false });
    const user = (reply.json as { user?: { id?: string } } | null)?.user;
    authenticates = reply.status === 200 && user?.id === userId;
  }
  return { sessionRow: row !== undefined, context, authenticates, sessionId: row?.id };
}

/** Backup codes through the server-only viewBackupCodes (runner-side instance). */
export async function viewBackupCodes(auth: Auth, userId: string): Promise<string[]> {
  const result = (await (auth.api as any).viewBackupCodes({ body: { userId } })) as {
    backupCodes?: string[];
  };
  return [...(result.backupCodes ?? [])];
}
