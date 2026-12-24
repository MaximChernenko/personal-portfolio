// Test-only Owner fixture (story 7.1): drives the admin CLI's commands
// in-process with a scripted terminal, and the five auth routes over HTTP
// with an authenticator computed from the printed otpauth URI. Excluded from
// the build, like everything under src/testing/.
import { CSRF_HEADER } from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import type { Kysely } from "kysely";
import { createAuth } from "#api/adapters/auth/auth.js";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import type { AdminDeps, AdminIo } from "#api/cli/owner-admin.js";
import { AUTH_RATE_LIMIT } from "#api/production.js";
import { TEST_AUTH_ORIGIN, TEST_AUTH_SECRET } from "./test-app.js";
import { codeFromUri } from "./totp.js";

export const OWNER_EMAIL = "owner@example.org";
export const OWNER_PASSWORD = "correct horse battery staple";
export const AUTH = "/api/auth";

/** A scripted terminal: queued answers, recorded output. */
export class ScriptedIo implements AdminIo {
  readonly printed: string[] = [];
  readonly secrets: string[];
  /** Answers to visible prompts; a function sees everything printed so far. */
  readonly lines: (string | ((printed: string) => string | Promise<string>))[];

  constructor(secrets: string[] = [], lines: ScriptedIo["lines"] = []) {
    this.secrets = [...secrets];
    this.lines = [...lines];
  }

  async secret(): Promise<string> {
    const next = this.secrets.shift();
    if (next === undefined) throw new Error("no scripted secret left");
    return next;
  }

  async line(): Promise<string> {
    const next = this.lines.shift();
    if (next === undefined) throw new Error("no scripted line left");
    return typeof next === "function" ? next(this.output) : next;
  }

  print(text: string): void {
    this.printed.push(text);
  }

  get output(): string {
    return this.printed.join("\n");
  }
}

/** The otpauth URI the CLI printed last. */
export function printedUri(output: string): string {
  const matches = output.match(/otpauth:\/\/\S+/g);
  if (!matches) throw new Error("no otpauth URI was printed");
  return matches[matches.length - 1];
}

/** The backup codes the CLI printed last. */
export function printedBackupCodes(output: string): string[] {
  const section = output.split("Backup codes").pop() ?? "";
  return section.match(/\b[A-Za-z0-9]{5}-[A-Za-z0-9]{5}\b/g) ?? [];
}

/**
 * Answers the enrolment prompt with the code of the step after the current
 * one: still accepted (±1 step), and claimed by the CLI's verification, so
 * tests sign in with other steps' codes.
 */
export const enrolmentCode = (output: string) =>
  codeFromUri(printedUri(output), 1);

/**
 * `enrolmentCode`, recorded in `used` as it is given. Computing it again after
 * the enrolment is not the same: once a step has passed it is another code,
 * and `unusedCode` would hand out the one the enrolment claimed.
 */
export const recordedEnrolmentCode =
  (used: Set<string>) =>
  (output: string): string => {
    const code = enrolmentCode(output);
    used.add(code);
    return code;
  };

/** The CLI's dependencies on the admin role, with the test root's secret. */
export interface AdminHandle {
  readonly database: Database;
  deps(io: AdminIo): AdminDeps;
  destroy(): Promise<void>;
}

export function adminHandle(url: string): AdminHandle {
  const database = createDatabase(url);
  const db = database.db as Kysely<unknown>;
  const auth = createAuth({
    db,
    secret: TEST_AUTH_SECRET,
    origin: TEST_AUTH_ORIGIN,
    rateLimit: AUTH_RATE_LIMIT,
  });
  return {
    database,
    deps: (io) => ({ auth, db, io }),
    destroy: () => database.destroy(),
  };
}

export interface EnrolledOwner {
  readonly uri: string;
  readonly backupCodes: string[];
}

/** Every `Set-Cookie` line of a response. */
export function setCookies(response: LightMyRequestResponse): string[] {
  const header = response.headers["set-cookie"];
  if (header === undefined) return [];
  return [header].flat();
}

/** `name=value` of the named cookie a response sets with a non-empty value. */
export function cookieFrom(
  response: LightMyRequestResponse,
  name: string,
): string | undefined {
  for (const line of setCookies(response)) {
    const pair = line.split(";", 1)[0];
    const [cookieName, ...rest] = pair.split("=");
    const value = rest.join("=");
    if (cookieName === name && value !== "") return `${cookieName}=${value}`;
  }
  return undefined;
}

export const SESSION_COOKIE = "better-auth.session_token";
export const CHALLENGE_COOKIE = "better-auth.two_factor";

/**
 * Same-origin request headers of the CMS: its `Origin`, the fixed CSRF header
 * (story 7.4) and a JSON body type.
 */
export function sameOrigin(cookie?: string): Record<string, string> {
  return {
    origin: TEST_AUTH_ORIGIN,
    [CSRF_HEADER.name]: CSRF_HEADER.value,
    "content-type": "application/json",
    ...(cookie === undefined ? {} : { cookie }),
  };
}

/** Password sign-in; returns the response and its challenge cookie. */
export async function signIn(
  app: FastifyInstance,
  password = OWNER_PASSWORD,
): Promise<{ response: LightMyRequestResponse; challenge?: string }> {
  const response = await app.inject({
    method: "POST",
    url: `${AUTH}/sign-in/email`,
    headers: sameOrigin(),
    payload: JSON.stringify({ email: OWNER_EMAIL, password }),
  });
  return { response, challenge: cookieFrom(response, CHALLENGE_COOKIE) };
}

/** A second-factor verification on a challenge. */
export function verify(
  app: FastifyInstance,
  kind: "totp" | "backup-code",
  challenge: string | undefined,
  code: string,
  extra: Record<string, unknown> = {},
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "POST",
    url: `${AUTH}/two-factor/verify-${kind}`,
    headers: sameOrigin(challenge),
    payload: JSON.stringify({ code, ...extra }),
  });
}

/** Password + TOTP over HTTP; returns the session cookie. */
export async function ownerSession(
  app: FastifyInstance,
  uri: string,
  offset = 0,
): Promise<string> {
  return ownerSessionWithCode(app, codeFromUri(uri, offset));
}

/** Password + this authenticator code over HTTP; returns the session cookie. */
export async function ownerSessionWithCode(
  app: FastifyInstance,
  code: string,
): Promise<string> {
  const { challenge } = await signIn(app);
  const response = await verify(app, "totp", challenge, code);
  const session = cookieFrom(response, SESSION_COOKIE);
  if (response.statusCode !== 200 || session === undefined) {
    throw new Error(`sign-in failed: ${response.statusCode}`);
  }
  return session;
}

/**
 * The code of the first offset of [0, 1, −1] (all accepted, ±1 step) that
 * `used` does not hold, recorded in it (story 8.3). The replay guard claims
 * every verified code for 150 s, the enrolment's included (`enrolmentCode`
 * answers with the next step's), so a sign-in after a step boundary must not
 * reuse a code the test already spent. The guard stays on; nothing retries.
 */
export function unusedCode(uri: string, used: Set<string>): string {
  for (const offset of [0, 1, -1]) {
    const code = codeFromUri(uri, offset);
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
  }
  throw new Error("every accepted authenticator code was used already");
}
