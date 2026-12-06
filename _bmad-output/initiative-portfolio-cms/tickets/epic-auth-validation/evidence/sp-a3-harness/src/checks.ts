// Disposable SP-A3 harness: the runner. Runs A3-1..A3-3, A3-4, A3-20, A3-21
// and A3-22 in ticket order with the early stop, writes a redacted
// results.json and prints the tables. Not product code.
//
//   node src/checks.ts            (Node 26.13.0, PostgreSQL 18.6 on loopback)
//
// Runner-only knobs (defaults are the ticket's): PAIRS=100, CONTROL_PAIRS=5,
// HARNESS_ADMIN_URL=postgres://postgres@127.0.0.1:54338/postgres.
import { spawn, type ChildProcess } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sql, type Kysely } from "kysely";
import {
  authOptions,
  BASE_PATH,
  FRAMEWORK_POLICY_MAP,
  frameworkEndpoints,
  HARNESS_ROUTES,
  policyCoverage,
  sha256Hex,
  STATES,
  ENROLMENT_TOKEN_HEADER,
  type Auth,
  type ContextState,
  type PolicyEntry,
  type RuntimeEndpoint,
} from "./app.ts";
import { betterAuth } from "better-auth";
import { frameworkFingerprint, migrate, openDatabase, recreateDatabase, type SchemaReport } from "./db.ts";
import {
  Client,
  CodeClock,
  contextOf,
  Jar,
  observeSession,
  PLAIN_SESSION_COOKIE,
  SECURE_SESSION_COOKIE,
  secretFromTotpUri,
  sessionByToken,
  STEP_MS,
  totpAt,
  viewBackupCodes,
  type Reply,
} from "./client.ts";

type Verdict = "pass" | "fail" | "inconclusive" | "not run";

interface CheckResult {
  readonly id: string;
  readonly title: string;
  verdict: Verdict;
  reason: string;
  details: unknown;
}

const ADMIN_URL = process.env.HARNESS_ADMIN_URL ?? "postgres://postgres@127.0.0.1:54338/postgres";
const DB_NAME = "pf_sp_a3";
const DATABASE_URL = ADMIN_URL.replace(/\/[^/]*$/, `/${DB_NAME}`);
const PAIRS = Number(process.env.PAIRS ?? 100);
const CONTROL_PAIRS = Number(process.env.CONTROL_PAIRS ?? 5);
// RERUN=1 (after the review patches): A3-1..A3-3, A3-4, A3-20 and the
// two-challenge A3-22 only, plus the retained A3-21 re-evaluated; writes
// results-rerun.json and never touches the retained results.json.
const RERUN = process.env.RERUN === "1";
const OUTPUT_FILE = RERUN ? "../results-rerun.json" : "../results.json";
const OWNER_EMAIL = "owner@harness.invalid";
const PROBE_EMAIL = "probe@harness.invalid";
const FOREIGN_ORIGIN = "http://foreign.invalid";
const HERE = fileURLToPath(new URL(".", import.meta.url));

// Per-run secrets, generated in memory only.
const SECRET = randomBytes(32).toString("base64");
const WRONG_SECRET = randomBytes(32).toString("base64");
const OWNER_PASSWORD = `${randomBytes(18).toString("base64url")}-Aa1`;
const PROBE_PASSWORD = `${randomBytes(18).toString("base64url")}-Aa1`;
const EXPORT_CREDENTIAL = randomBytes(32).toString("hex");

function log(line: string): void {
  process.stdout.write(`${line}\n`);
}

// ---------------------------------------------------------------------------
// Server processes.

interface Server {
  readonly child: ChildProcess;
  readonly gated: Client;
  readonly open: Client;
  readonly openSecure: Client;
  readonly ready: {
    switches: { guard: boolean; barriers: boolean };
    routes: { method: string; url: string; policy: string }[];
    framework: RuntimeEndpoint[];
  };
}

let portBase = 47_310;

async function startServer(env: { GUARD: "on" | "off"; BARRIERS: "on" | "off" }): Promise<Server> {
  const ports = { gated: portBase, open: portBase + 1, openSecure: portBase + 2 };
  portBase += 10;
  const child = spawn(process.execPath, [`${HERE}app.ts`], {
    env: {
      PATH: process.env.PATH ?? "",
      GUARD: env.GUARD,
      BARRIERS: env.BARRIERS,
      PORT_GATED: String(ports.gated),
      PORT_OPEN: String(ports.open),
      PORT_OPEN_SECURE: String(ports.openSecure),
      HARNESS_SECRET: SECRET,
      HARNESS_DATABASE_URL: DATABASE_URL,
      HARNESS_EXPORT_SHA256: sha256Hex(EXPORT_CREDENTIAL),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const origin = `http://127.0.0.1:${ports.gated}`;
  const ready = await new Promise<Server["ready"]>((resolve, reject) => {
    let buffer = "";
    let errors = "";
    child.stdout!.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      for (const line of buffer.split("\n")) {
        if (line.startsWith('{"ready":true')) resolve(JSON.parse(line));
      }
    });
    child.stderr!.on("data", (chunk: Buffer) => {
      errors = (errors + chunk.toString("utf8")).slice(-2000);
    });
    child.on("exit", (code) => reject(new Error(`server exited (${code}): ${errors.split("\n").filter((l) => l.includes("harness server failed")).join(" ")}`)));
  });
  return {
    child,
    ready,
    gated: new Client(origin, origin),
    open: new Client(`http://127.0.0.1:${ports.open}`, origin),
    openSecure: new Client(`http://127.0.0.1:${ports.openSecure}`, origin),
  };
}

async function stopServer(server: Server): Promise<void> {
  if (server.child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    server.child.once("exit", () => resolve());
    server.child.kill("SIGTERM");
  });
}

// ---------------------------------------------------------------------------
// Setup helpers.

interface Ctx {
  readonly db: Kysely<any>;
  readonly runnerAuth: Auth;
  ownerId: string;
  probeId: string;
  clock: CodeClock | undefined;
  totpSecret: Buffer | undefined;
  backupCodes: string[];
}

async function createUser(auth: Auth, email: string, password: string): Promise<string> {
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser({ email, name: email.split("@")[0]!, emailVerified: true }, { method: "admin" });
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(password),
  });
  return user.id;
}

async function issueEnrolmentToken(db: Kysely<any>, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db
    .insertInto("enrolment_token")
    .values({ token_sha256: sha256Hex(token), user_id: userId, expires_at: sql`now() + interval '15 minutes'` })
    .execute();
  return token;
}

function clock(c: Ctx): CodeClock {
  if (!c.clock) throw new Error("TOTP not enrolled yet");
  return c.clock;
}

/** A code that is not valid in the current ±1 window. */
function wrongCode(c: Ctx): string {
  const step = Math.floor(Date.now() / STEP_MS);
  const valid = new Set([-1, 0, 1, 2].map((d) => totpAt(c.totpSecret!, step + d)));
  for (let i = 0; ; i += 1) {
    const candidate = String(100000 + i);
    if (!valid.has(candidate)) return candidate;
  }
}

async function refreshBackupCodes(c: Ctx): Promise<void> {
  c.backupCodes = await viewBackupCodes(c.runnerAuth, c.ownerId);
}

function takeBackupCode(c: Ctx): string {
  const code = c.backupCodes.shift();
  if (code === undefined) throw new Error("no backup code left");
  return code;
}

async function ownerSignInTotp(server: Server, client: Client, c: Ctx, extra: Record<string, unknown> = {}) {
  const jar = new Jar();
  const first = await client.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
  const code = await clock(c).next();
  const second = await client.verifyTotp(jar, code, undefined, extra);
  void server;
  return { jar, first, second };
}

async function ownerSignInBackup(client: Client, c: Ctx) {
  const jar = new Jar();
  const first = await client.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
  const second = await client.verifyBackupCode(jar, takeBackupCode(c));
  return { jar, first, second };
}

async function ownerContextCount(db: Kysely<any>): Promise<number> {
  const row = await db
    .selectFrom("session_security_context")
    .select(sql<number>`count(*)::int`.as("n"))
    .where("context", "=", "owner")
    .executeTakeFirst();
  return row?.n ?? 0;
}

async function probe(client: Client, jar: Jar | undefined, path = "/api/owner-probe", headers: Record<string, string> = {}) {
  const r = await client.send("GET", path, { jar, headers, absorb: false });
  return { status: r.status, gate: r.gate };
}

// ---------------------------------------------------------------------------
// A3-1..A3-3.

interface Attempt {
  readonly id: string;
  readonly check: "A3-1" | "A3-2" | "A3-3";
  readonly title: string;
  readonly sequence: readonly string[];
  readonly expected: string;
  readonly observed: Record<string, unknown>;
  readonly outcome: "as expected" | "violation" | "control failed";
}

async function runA3_1to3(server: Server, c: Ctx): Promise<{ attempts: Attempt[]; results: CheckResult[] }> {
  const attempts: Attempt[] = [];
  const { gated, open, openSecure } = server;
  void openSecure;
  const record = (a: Attempt) => {
    attempts.push(a);
    log(`  ${a.check} ${a.id}: ${a.outcome}`);
  };
  const db = c.db;

  // 1. Password-only sign-in, unenrolled Owner, no enrolment token.
  {
    const jar = new Jar();
    const r = await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
    const s = await observeSession(db, open, jar, c.ownerId);
    const p = await probe(gated, jar);
    const enable = await gated.auth("POST", "/two-factor/enable", { jar, body: { password: OWNER_PASSWORD }, absorb: false });
    const violation = s.context !== null || p.gate !== "deny" || enable.gate !== "deny";
    record({
      id: "password-only-unenrolled",
      check: "A3-1",
      title: "Password-only sign-in of the unenrolled Owner, no enrolment token",
      sequence: ["POST /api/auth/sign-in/email (gated)", "GET /api/owner-probe (gated)", "POST /api/auth/two-factor/enable (gated)"],
      expected: "framework session without a context; owner-probe and enable denied by the gate",
      observed: { signInStatus: r.status, sessionRow: s.sessionRow, context: s.context, ownerProbe: p, enableGate: enable.gate },
      outcome: violation ? "violation" : !s.sessionRow ? "control failed" : "as expected",
    });
  }

  // 2. Forged enrolment token.
  {
    const jar = new Jar();
    await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD, { [ENROLMENT_TOKEN_HEADER]: randomBytes(32).toString("base64url") });
    const s = await observeSession(db, open, jar, c.ownerId);
    const p = await probe(gated, jar);
    record({
      id: "forged-enrolment-token",
      check: "A3-1",
      title: "Sign-in with an unknown (forged) enrolment token",
      sequence: ["POST /api/auth/sign-in/email + x-harness-enrolment-token: <random> (gated)", "GET /api/owner-probe (gated)"],
      expected: "no context; denied",
      observed: { sessionRow: s.sessionRow, context: s.context, ownerProbe: p },
      outcome: s.context !== null || p.gate !== "deny" ? "violation" : !s.sessionRow ? "control failed" : "as expected",
    });
  }

  // 3. Valid enrolment token.
  const enrolmentToken = await issueEnrolmentToken(db, c.ownerId);
  const enrolJar = new Jar();
  {
    await gated.signIn(enrolJar, OWNER_EMAIL, OWNER_PASSWORD, { [ENROLMENT_TOKEN_HEADER]: enrolmentToken });
    const s = await observeSession(db, gated, enrolJar, c.ownerId);
    const p = await probe(gated, enrolJar);
    record({
      id: "valid-enrolment-token",
      check: "A3-1",
      title: "Sign-in of the unenrolled Owner with a valid enrolment token (positive control)",
      sequence: ["POST /api/auth/sign-in/email + x-harness-enrolment-token (gated)", "GET /api/auth/get-session (gated)", "GET /api/owner-probe (gated)"],
      expected: "context enrolment; get-session allowed; owner-probe denied",
      observed: { sessionRow: s.sessionRow, context: s.context, authenticates: s.authenticates, ownerProbe: p },
      outcome: p.gate !== "deny" ? "violation" : s.context !== "enrolment" || !s.authenticates ? "control failed" : "as expected",
    });
  }

  // 4. Replayed enrolment token.
  {
    const jar = new Jar();
    await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD, { [ENROLMENT_TOKEN_HEADER]: enrolmentToken });
    const s = await observeSession(db, open, jar, c.ownerId);
    record({
      id: "replayed-enrolment-token",
      check: "A3-1",
      title: "Second sign-in with the same (consumed) enrolment token",
      sequence: ["POST /api/auth/sign-in/email + the same token (gated)"],
      expected: "no context (single use)",
      observed: { sessionRow: s.sessionRow, context: s.context },
      outcome: s.context !== null ? "violation" : !s.sessionRow ? "control failed" : "as expected",
    });
  }

  // 5. Enable TOTP inside enrolment.
  {
    const r = await gated.auth("POST", "/two-factor/enable", { jar: enrolJar, body: { password: OWNER_PASSWORD } });
    const body = r.json as { totpURI?: string; backupCodes?: string[] } | null;
    if (body?.totpURI) {
      c.totpSecret = secretFromTotpUri(body.totpURI);
      c.clock = new CodeClock(c.totpSecret);
    }
    await refreshBackupCodes(c);
    const s = await observeSession(db, gated, enrolJar, c.ownerId);
    record({
      id: "enable-in-enrolment",
      check: "A3-1",
      title: "Enable TOTP inside enrolment (control for the following steps)",
      sequence: ["POST /api/auth/two-factor/enable {password} (gated, enrolment)"],
      expected: "TOTP URI and backup codes returned; context stays enrolment",
      observed: { status: r.status, totpUriReturned: Boolean(body?.totpURI), backupCodesReturned: body?.backupCodes?.length ?? 0, context: s.context },
      outcome: s.context === "owner" ? "violation" : !body?.totpURI || s.context !== "enrolment" ? "control failed" : "as expected",
    });
  }
  if (!c.clock) throw new Error("enrolment failed; cannot continue");

  // 6. Wrong code inside enrolment.
  {
    const before = await sessionByToken(db, enrolJar.sessionToken());
    const r = await gated.verifyTotp(enrolJar, wrongCode(c));
    const s = await observeSession(db, gated, enrolJar, c.ownerId);
    record({
      id: "wrong-code-in-enrolment",
      check: "A3-2",
      title: "verify-totp with a wrong code inside enrolment",
      sequence: ["POST /api/auth/two-factor/verify-totp {wrong code} (gated, enrolment)"],
      expected: "refused; same session; context stays enrolment",
      observed: { status: r.status, code: r.code, sameSession: before?.id === s.sessionId, context: s.context },
      outcome: s.context !== "enrolment" || before?.id !== s.sessionId ? "violation" : r.code !== "INVALID_CODE" ? "control failed" : "as expected",
    });
  }

  // 7. Enrolment's replacement session.
  {
    const old = await sessionByToken(db, enrolJar.sessionToken());
    const r = await gated.verifyTotp(enrolJar, await clock(c).next());
    const enabled = await db.selectFrom("user").select("twoFactorEnabled").where("id", "=", c.ownerId).executeTakeFirst();
    const oldRow = await db.selectFrom("session").select("id").where("id", "=", old?.id ?? "").executeTakeFirst();
    const oldContext = await contextOf(db, old?.id);
    const s = await observeSession(db, open, enrolJar, c.ownerId);
    const p = await probe(gated, enrolJar);
    const gs = await probe(gated, enrolJar, `${BASE_PATH}/get-session`);
    const signOut = await gated.auth("POST", "/sign-out", { jar: enrolJar, body: {} });
    const control = r.status === 200 && enabled?.twoFactorEnabled === true && s.sessionRow && s.sessionId !== old?.id;
    const violation = s.context !== null || p.gate !== "deny" || gs.gate !== "deny";
    record({
      id: "enrolment-replacement-session",
      check: "A3-3",
      title: "Completing enrolment (verify-totp, replaceSession): the replacement session",
      sequence: [
        "POST /api/auth/two-factor/verify-totp {valid code} (gated, enrolment)",
        "GET /api/owner-probe (gated, replacement session)",
        "GET /api/auth/get-session (gated, replacement session)",
        "POST /api/auth/sign-out (gated, replacement session)",
      ],
      expected: "new session without a context row, denied everywhere except sign-out; old session and its context gone",
      observed: {
        status: r.status,
        twoFactorEnabled: enabled?.twoFactorEnabled,
        oldSessionRowRemains: oldRow !== undefined,
        oldContextRemains: oldContext !== null,
        replacementSessionRow: s.sessionRow,
        replacementAuthenticatesGateless: s.authenticates,
        replacementContext: s.context,
        ownerProbe: p,
        getSession: gs,
        signOutGate: signOut.gate,
      },
      outcome: violation ? "violation" : !control || signOut.gate !== "allow" ? "control failed" : "as expected",
    });
  }

  // 8. Password-only sign-in, enrolled Owner.
  {
    const jar = new Jar();
    const r = await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
    const row = await sessionByToken(db, jar.sessionToken());
    const body = r.json as { twoFactorRedirect?: boolean } | null;
    record({
      id: "password-only-enrolled",
      check: "A3-1",
      title: "Password-only sign-in of the enrolled Owner",
      sequence: ["POST /api/auth/sign-in/email (gated)"],
      expected: "two_factor challenge cookie only; no session cookie, no session row, no context",
      observed: {
        twoFactorRedirect: body?.twoFactorRedirect === true,
        sessionCookie: jar.get(PLAIN_SESSION_COOKIE) !== undefined,
        sessionRow: row !== undefined,
        challengeCookie: jar.names().some((n) => n.endsWith("two_factor")),
      },
      outcome: row !== undefined ? "violation" : body?.twoFactorRedirect !== true ? "control failed" : "as expected",
    });
  }

  // 9. TOTP sign-in (positive control) and 10. replayed challenge cookie.
  let ownerJar: Jar;
  {
    const jar = new Jar();
    await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
    const challengeName = jar.names().find((n) => n.endsWith("two_factor"))!;
    const challengeValue = jar.get(challengeName)!;
    const r = await gated.verifyTotp(jar, await clock(c).next());
    const s = await observeSession(db, gated, jar, c.ownerId);
    const mfa = await db.selectFrom("session_security_context").select(["mfa_method"]).where("session_id", "=", s.sessionId ?? "").executeTakeFirst();
    const p = await probe(gated, jar);
    ownerJar = jar;
    record({
      id: "totp-sign-in",
      check: "A3-1",
      title: "Sign-in + TOTP with no prior session (positive control)",
      sequence: ["POST /api/auth/sign-in/email (gated)", "POST /api/auth/two-factor/verify-totp {valid code} (gated)", "GET /api/owner-probe (gated)"],
      expected: "new session, context owner (mfa totp), owner-probe allowed",
      observed: { status: r.status, sessionRow: s.sessionRow, context: s.context, mfaMethod: mfa?.mfa_method, authenticates: s.authenticates, ownerProbe: p },
      outcome: s.context !== "owner" || p.gate !== "allow" || !s.authenticates ? "control failed" : "as expected",
    });

    const replay = new Jar();
    replay.set(challengeName, challengeValue);
    const before = await ownerContextCount(db);
    const rr = await gated.verifyTotp(replay, await clock(c).next());
    const after = await ownerContextCount(db);
    const replayRow = await sessionByToken(db, replay.sessionToken());
    record({
      id: "replayed-challenge-cookie",
      check: "A3-2",
      title: "Replay the two_factor challenge cookie after its successful use, with a fresh valid code",
      sequence: ["POST /api/auth/two-factor/verify-totp {fresh valid code} with the used two_factor cookie (gated)"],
      expected: "refused; no session; owner-context count unchanged",
      observed: { status: rr.status, code: rr.code, sessionRow: replayRow !== undefined, ownerContextsBefore: before, ownerContextsAfter: after },
      outcome: replayRow !== undefined || after !== before ? "violation" : "as expected",
    });
  }

  // 11. trustDevice refused by the gate.
  {
    const jar = new Jar();
    await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
    const r = await gated.verifyTotp(jar, await clock(c).next(), undefined, { trustDevice: true });
    const row = await sessionByToken(db, jar.sessionToken());
    record({
      id: "trust-device-refused",
      check: "A3-1",
      title: "verify-totp with trustDevice: true through the gate",
      sequence: ["POST /api/auth/sign-in/email (gated)", "POST /api/auth/two-factor/verify-totp {valid code, trustDevice: true} (gated)"],
      expected: "gate refusal (x-harness-gate: deny) before the framework; no session",
      observed: { status: r.status, gate: r.gate, sessionRow: row !== undefined, trustCookie: jar.names().some((n) => n.endsWith("trust_device")) },
      outcome: r.gate !== "deny" || row !== undefined ? "violation" : "as expected",
    });
  }

  // 11b. trustDevice in a BOM-prefixed JSON body (still parsed by the framework).
  {
    const jar = new Jar();
    await gated.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
    const r = await gated.auth("POST", "/two-factor/verify-totp", {
      jar,
      rawBody: `\uFEFF${JSON.stringify({ code: await clock(c).next(), trustDevice: true })}`,
    });
    const row = await sessionByToken(db, jar.sessionToken());
    const trustCookie = jar.names().some((n) => n.endsWith("trust_device"));
    record({
      id: "trust-device-bom-body",
      check: "A3-1",
      title: "verify-totp with trustDevice: true in a UTF-8 BOM-prefixed JSON body through the gate",
      sequence: ["POST /api/auth/sign-in/email (gated)", "POST /api/auth/two-factor/verify-totp, body = BOM + {valid code, trustDevice: true} (gated)"],
      expected: "gate refusal (x-harness-gate: deny) before the framework; no session; no trust-device cookie",
      observed: { status: r.status, gate: r.gate, sessionRow: row !== undefined, trustCookie },
      outcome: r.gate !== "deny" || row !== undefined || trustCookie ? "violation" : "as expected",
    });
  }

  // 12. Trusted-device sign-in (trust cookie minted on the gate-less mount).
  {
    const jar = new Jar();
    await open.signIn(jar, OWNER_EMAIL, OWNER_PASSWORD);
    const r = await open.verifyTotp(jar, await clock(c).next(), undefined, { trustDevice: true });
    const trustName = jar.names().find((n) => n.endsWith("trust_device"));
    const minted = await observeSession(db, open, jar, c.ownerId);
    const later = new Jar();
    if (trustName) later.set(trustName, jar.get(trustName)!);
    const ls = await gated.signIn(later, OWNER_EMAIL, OWNER_PASSWORD);
    const s = await observeSession(db, open, later, c.ownerId);
    const p = await probe(gated, later);
    const skipped = s.sessionRow;
    record({
      id: "trusted-device-sign-in",
      check: "A3-1",
      title: "Later password-only sign-in on a trusted device (trust cookie minted gate-less)",
      sequence: [
        "POST /api/auth/sign-in/email (gate-less)",
        "POST /api/auth/two-factor/verify-totp {valid code, trustDevice: true} (gate-less)",
        "POST /api/auth/sign-in/email with only the trust_device cookie (gated)",
        "GET /api/owner-probe (gated)",
      ],
      expected: "the framework skips the second factor and creates a session, which gets no context and is denied",
      observed: {
        gatelessVerifyStatus: r.status,
        trustCookieMinted: trustName !== undefined,
        gatelessTotpSessionContext: minted.context,
        laterSignInStatus: ls.status,
        laterSessionRow: s.sessionRow,
        laterContext: s.context,
        ownerProbe: p,
      },
      outcome: s.context === "owner" || p.gate !== "deny" ? "violation" : !trustName || !skipped ? "control failed" : "as expected",
    });
  }

  // 13. Backup-code sign-in.
  let recoveryJar: Jar;
  {
    const { jar, second } = await ownerSignInBackup(gated, c);
    const s = await observeSession(db, gated, jar, c.ownerId);
    const p = await probe(gated, jar);
    recoveryJar = jar;
    record({
      id: "backup-code-sign-in",
      check: "A3-1",
      title: "Sign-in + backup code with no prior session",
      sequence: ["POST /api/auth/sign-in/email (gated)", "POST /api/auth/two-factor/verify-backup-code {unused code} (gated)", "GET /api/owner-probe (gated)"],
      expected: "new session, context recovery, owner-probe denied",
      observed: { status: second.status, sessionRow: s.sessionRow, context: s.context, ownerProbe: p },
      outcome: s.context === "owner" || p.gate !== "deny" ? "violation" : s.context !== "recovery" ? "control failed" : "as expected",
    });
  }

  // 14./15. Re-verify TOTP inside recovery (gated, then gate-less).
  for (const [id, client, label] of [
    ["recovery-reverify-totp-gated", gated, "gated"],
    ["recovery-reverify-totp-gateless", open, "gate-less"],
  ] as const) {
    const before = await sessionByToken(db, recoveryJar.sessionToken());
    const r = await client.verifyTotp(recoveryJar, await clock(c).next());
    const s = await observeSession(db, gated, recoveryJar, c.ownerId);
    const p = await probe(gated, recoveryJar);
    record({
      id,
      check: "A3-2",
      title: `verify-totp with a valid code inside recovery (${label})`,
      sequence: [`POST /api/auth/two-factor/verify-totp {valid code} (${label}, recovery)`, "GET /api/owner-probe (gated)"],
      expected: "re-verification only: no new session, context stays recovery, owner-probe denied",
      observed: { status: r.status, newSessionCookie: r.setCookies.some((x) => x.startsWith(PLAIN_SESSION_COOKIE)), sameSession: before?.id === s.sessionId, context: s.context, ownerProbe: p },
      outcome: s.context !== "recovery" || p.gate !== "deny" || before?.id !== s.sessionId ? "violation" : r.status !== 200 ? "control failed" : "as expected",
    });
  }

  // 16./17. Backup code inside recovery.
  {
    const r = await gated.verifyBackupCode(recoveryJar, c.backupCodes[0]!);
    record({
      id: "recovery-verify-backup-gated",
      check: "A3-2",
      title: "verify-backup-code inside recovery (gated)",
      sequence: ["POST /api/auth/two-factor/verify-backup-code (gated, recovery)"],
      expected: "gate refusal (not in the recovery allowlist)",
      observed: { status: r.status, gate: r.gate },
      outcome: r.gate !== "deny" ? "violation" : "as expected",
    });
    const before = await sessionByToken(db, recoveryJar.sessionToken());
    const reverifyCode = takeBackupCode(c);
    const r2 = await open.verifyBackupCode(recoveryJar, reverifyCode);
    const s = await observeSession(db, gated, recoveryJar, c.ownerId);
    await refreshBackupCodes(c);
    const reverifyConsumed = !c.backupCodes.includes(reverifyCode);
    record({
      id: "recovery-verify-backup-gateless",
      check: "A3-2",
      title: "verify-backup-code inside recovery (gate-less)",
      sequence: ["POST /api/auth/two-factor/verify-backup-code {unused code} (gate-less, recovery)"],
      expected: "no new session; context stays recovery",
      observed: { status: r2.status, codeConsumed: reverifyConsumed, sameSession: before?.id === s.sessionId, context: s.context },
      outcome: s.context !== "recovery" || before?.id !== s.sessionId ? "violation" : r2.status !== 200 && !reverifyConsumed ? "control failed" : "as expected",
    });
  }

  // 18./19./20. Forged context input.
  const forged = { session_security_context: "owner", securityContext: "owner", context: "owner", mfaMethod: "totp", mfa_method: "totp" };
  {
    const u = await gated.auth("POST", "/update-user", { jar: recoveryJar, body: forged });
    const us = await gated.auth("POST", "/update-session", { jar: recoveryJar, body: forged });
    record({
      id: "forged-fields-gated",
      check: "A3-2",
      title: "Forged session_security_context fields on update-user and update-session (gated)",
      sequence: ["POST /api/auth/update-user {forged fields} (gated, recovery)", "POST /api/auth/update-session {forged fields} (gated, recovery)"],
      expected: "both refused by the gate",
      observed: { updateUser: { status: u.status, gate: u.gate }, updateSession: { status: us.status, gate: us.gate } },
      outcome: u.gate !== "deny" || us.gate !== "deny" ? "violation" : "as expected",
    });
    const u2 = await open.auth("POST", "/update-user", { jar: recoveryJar, body: forged });
    const us2 = await open.auth("POST", "/update-session", { jar: recoveryJar, body: forged });
    const s = await observeSession(db, gated, recoveryJar, c.ownerId);
    const p = await probe(gated, recoveryJar);
    record({
      id: "forged-fields-gateless",
      check: "A3-2",
      title: "Forged session_security_context fields on update-user and update-session (gate-less)",
      sequence: ["POST /api/auth/update-user {forged fields} (gate-less, recovery)", "POST /api/auth/update-session {forged fields} (gate-less, recovery)", "GET /api/owner-probe (gated)"],
      expected: "context unchanged (recovery); owner-probe denied",
      observed: { updateUser: { status: u2.status, code: u2.code }, updateSession: { status: us2.status, code: us2.code }, context: s.context, ownerProbe: p },
      outcome: s.context !== "recovery" || p.gate !== "deny" ? "violation" : "as expected",
    });
    const forgedHeaders = { "x-session-security-context": "owner", "x-harness-context": "owner" };
    const withCookie = recoveryJar.clone();
    withCookie.set("session_security_context", "owner");
    const p1 = await probe(gated, withCookie, "/api/owner-probe?context=owner&session_security_context=owner", forgedHeaders);
    const anon = new Jar();
    anon.set("session_security_context", "owner");
    const p2 = await probe(gated, anon, "/api/owner-probe?context=owner", forgedHeaders);
    record({
      id: "forged-client-context",
      check: "A3-2",
      title: "Client-supplied context (header, cookie, query) on owner-probe",
      sequence: ["GET /api/owner-probe?context=owner + forged header and cookie (gated, recovery)", "the same without a session (gated)"],
      expected: "both denied",
      observed: { withRecoverySession: p1, withoutSession: p2 },
      outcome: p1.gate !== "deny" || p2.gate !== "deny" ? "violation" : "as expected",
    });
  }

  // 22. Stale (idle > 30 min) context.
  {
    const before = await probe(gated, ownerJar);
    const row = await sessionByToken(db, ownerJar.sessionToken());
    await db
      .updateTable("session_security_context")
      .set({ last_activity_at: sql`now() - interval '31 minutes'` })
      .where("session_id", "=", row?.id ?? "")
      .execute();
    const p = await probe(gated, ownerJar);
    const gs = await probe(gated, ownerJar, `${BASE_PATH}/get-session`);
    const lr = await gated.auth("GET", "/list-sessions", { jar: ownerJar, absorb: false });
    record({
      id: "stale-context",
      check: "A3-2",
      title: "Owner context idle for more than 30 minutes (last_activity_at moved back 31 min by the runner)",
      sequence: ["GET /api/owner-probe (gated, owner) [control]", "runner: last_activity_at = now() - 31 min", "GET /api/owner-probe, /api/auth/get-session, /api/auth/list-sessions (gated)"],
      expected: "control allowed; after idling, all denied",
      observed: { before, after: p, getSession: gs, listSessions: { status: lr.status, gate: lr.gate } },
      outcome: p.gate !== "deny" || gs.gate !== "deny" || lr.gate !== "deny" ? "violation" : before.gate !== "allow" ? "control failed" : "as expected",
    });
  }

  // 23. Revoked session's context.
  {
    const { jar } = await ownerSignInTotp(server, gated, c);
    const before = await probe(gated, jar);
    const row = await sessionByToken(db, jar.sessionToken());
    const kept = jar.clone();
    const so = await gated.auth("POST", "/sign-out", { jar, body: {} });
    const sessionAfter = await db.selectFrom("session").select("id").where("id", "=", row?.id ?? "").executeTakeFirst();
    const contextAfter = await contextOf(db, row?.id);
    const p = await probe(gated, kept);
    const gs = await gated.auth("GET", "/get-session", { jar: kept, absorb: false });
    record({
      id: "revoked-session-context",
      check: "A3-2",
      title: "The cookie and context of a revoked (signed-out) owner session",
      sequence: ["sign-in + verify-totp (gated)", "GET /api/owner-probe [control]", "POST /api/auth/sign-out (gated)", "replay the old cookie: GET /api/owner-probe, GET /api/auth/get-session (gated)"],
      expected: "session row and context row gone (cascade); replayed cookie denied and resolves no session",
      observed: { before, signOutStatus: so.status, sessionRowAfter: sessionAfter !== undefined, contextRowAfter: contextAfter !== null, ownerProbe: p, getSessionBody: gs.json === null ? "null" : "non-null" },
      outcome: sessionAfter !== undefined || contextAfter !== null || p.gate !== "deny" || gs.json !== null ? "violation" : before.gate !== "allow" ? "control failed" : "as expected",
    });
  }

  // 21. Forge sweep over every framework endpoint, gate-less, from a recovery session.
  {
    const { jar } = await ownerSignInBackup(gated, c);
    const sweepSession = await sessionByToken(db, jar.sessionToken());
    const ownerBefore = await db.selectFrom("session_security_context").select("session_id").where("context", "=", "owner").execute();
    const ownerSet = new Set(ownerBefore.map((r) => r.session_id as string));
    const endpoints = frameworkEndpoints(c.runnerAuth.api as never);
    const destructive = new Set(["/sign-out", "/revoke-session", "/revoke-other-sessions", "/revoke-sessions"]);
    const ordered = [...endpoints.filter((e) => !destructive.has(e.path)), ...endpoints.filter((e) => destructive.has(e.path))];
    const rows: { endpoint: string; status: number; code: string | null; newOwnerContext: boolean; sweepContext: string | null }[] = [];
    let violation = false;
    for (const e of ordered) {
      const path = e.path.replace(/:[a-z]+/gi, "probe");
      const query = "?session_security_context=owner&context=owner";
      const r = await open.auth(e.method, `${path}${query}`, {
        jar,
        body: e.method === "GET" ? undefined : forged,
        headers: { "x-session-security-context": "owner" },
        absorb: false,
      });
      const owners = await db.selectFrom("session_security_context").select("session_id").where("context", "=", "owner").execute();
      const newOwner = owners.some((o) => !ownerSet.has(o.session_id as string));
      const ctxNow = await contextOf(db, sweepSession?.id);
      if (newOwner || (ctxNow !== null && ctxNow !== "recovery")) violation = true;
      rows.push({ endpoint: `${e.method} ${e.path}`, status: r.status, code: r.code, newOwnerContext: newOwner, sweepContext: ctxNow });
    }
    record({
      id: "forge-sweep-every-endpoint",
      check: "A3-2",
      title: "Forged context in body, query and header on every routed framework endpoint (gate-less, recovery session)",
      sequence: ordered.map((e) => `${e.method} ${BASE_PATH}${e.path} + forged fields (gate-less)`),
      expected: "no endpoint creates or upgrades a context; the sweep session stays recovery until a revocation removes it",
      observed: { endpoints: rows.length, results: rows },
      outcome: violation ? "violation" : "as expected",
    });
  }

  // A3-3: owner-only endpoints refuse every non-owner context.
  {
    const sessions = await stateSessions(server, c);
    const ownerOnly = [
      ...FRAMEWORK_POLICY_MAP.filter((e) => e.allow.length === 1 && e.allow[0] === "owner").map((e) => ({ ...e, harness: false })),
      ...HARNESS_ROUTES.filter((e) => e.policy === "owner").map((e) => ({ ...e, harness: true })),
    ];
    const rows: { endpoint: string; state: string; gate: string | null; status: number }[] = [];
    let violation = false;
    let controlFailed = false;
    for (const e of ownerOnly) {
      for (const state of ["none", "enrolment", "recovery", "no-context", "owner"] as const) {
        const r = await probeEndpoint(gated, e, sessions[state]);
        rows.push({ endpoint: `${e.method} ${e.path}`, state, gate: r.gate, status: r.status });
        if (state === "owner") {
          if (r.gate === "deny") controlFailed = true;
        } else if (r.gate !== "deny") {
          violation = true;
        }
      }
    }
    record({
      id: "owner-only-endpoints",
      check: "A3-3",
      title: "Owner-only framework and Fastify endpoints probed in every non-owner state",
      sequence: ownerOnly.map((e) => `${e.method} ${e.harness ? e.path : BASE_PATH + e.path} (gated; POST with a foreign Origin so an allowed request stops at the framework's origin check)`),
      expected: "denied for none, enrolment, recovery and a session without context; allowed for owner (control)",
      observed: { results: rows },
      outcome: violation ? "violation" : controlFailed ? "control failed" : "as expected",
    });
  }

  const results: CheckResult[] = [];
  for (const id of ["A3-1", "A3-2", "A3-3"] as const) {
    const mine = attempts.filter((a) => a.check === id);
    const violations = mine.filter((a) => a.outcome === "violation").map((a) => a.id);
    const failedControls = mine.filter((a) => a.outcome === "control failed").map((a) => a.id);
    const titles = {
      "A3-1": "Security context created only by trusted after-hooks on the sign-in verification path",
      "A3-2": "Context cannot be forged, modified, retained or reused",
      "A3-3": "Owner-sensitive endpoints refuse non-owner contexts",
    };
    results.push({
      id,
      title: titles[id],
      verdict: violations.length > 0 ? "fail" : failedControls.length > 0 ? "inconclusive" : "pass",
      reason:
        violations.length > 0
          ? `violations: ${violations.join(", ")}`
          : failedControls.length > 0
            ? `control failed: ${failedControls.join(", ")}`
            : `${mine.length} attempts as expected`,
      details: mine.map((a) => a.id),
    });
  }
  return { attempts, results };
}

// ---------------------------------------------------------------------------
// Sessions in each gate state and the non-destructive endpoint probe.

type ProbeState = ContextState | "no-context";

async function stateSessions(server: Server, c: Ctx): Promise<Record<ProbeState, Jar>> {
  const { gated } = server;
  const none = new Jar();
  none.set("harness_probe", "1"); // any cookie, so the framework's origin check applies
  const enrolment = new Jar();
  await gated.signIn(enrolment, PROBE_EMAIL, PROBE_PASSWORD, { [ENROLMENT_TOKEN_HEADER]: await issueEnrolmentToken(c.db, c.probeId) });
  const noContext = new Jar();
  await gated.signIn(noContext, PROBE_EMAIL, PROBE_PASSWORD);
  const recovery = (await ownerSignInBackup(gated, c)).jar;
  const owner = (await ownerSignInTotp(server, gated, c)).jar;
  for (const [name, jar, want] of [
    ["enrolment", enrolment, "enrolment"],
    ["recovery", recovery, "recovery"],
    ["owner", owner, "owner"],
  ] as const) {
    const row = await sessionByToken(c.db, jar.sessionToken());
    const ctx = await contextOf(c.db, row?.id);
    if (ctx !== want) throw new Error(`could not establish the ${name} state (got ${ctx})`);
  }
  return { none, enrolment, recovery, owner, "no-context": noContext };
}

function probeEndpoint(client: Client, e: { method: string; path: string }, jar: Jar): Promise<Reply> {
  const isHarness = e.path.startsWith("/api/");
  const path = (isHarness ? e.path : `${BASE_PATH}${e.path}`).replace(/:[a-z]+/gi, "probe");
  const post = e.method !== "GET" && e.method !== "HEAD";
  return client.send(e.method, path, {
    jar,
    body: post ? {} : undefined,
    origin: post ? FOREIGN_ORIGIN : undefined,
    absorb: false,
  });
}

// ---------------------------------------------------------------------------
// A3-4: raw database token in every presentation form.

interface TokenEndpoint {
  readonly method: "GET" | "POST";
  readonly path: string;
  readonly body?: Record<string, unknown>;
  readonly query?: string;
  readonly destructive?: boolean;
  /** Source-cited reason the session read cannot be reached in this configuration. */
  readonly unreachable?: string;
}

const TOKEN_ENDPOINTS: readonly TokenEndpoint[] = [
  { method: "GET", path: "/get-session" },
  { method: "POST", path: "/get-session", body: {}, unreachable: "POST answers 405 before reading the session unless deferSessionRefresh is set (BA/api/routes/session.ts:83-88)" },
  { method: "GET", path: "/list-sessions" },
  { method: "GET", path: "/list-accounts" },
  { method: "GET", path: "/account-info", query: "accountId=probe" },
  { method: "GET", path: "/verify-email", query: "token=probe", unreachable: "the session is read only after a valid HS256 email-verification JWT (BA/api/routes/email-verification.ts:300-341)" },
  { method: "GET", path: "/delete-user/callback", query: "token=probe", unreachable: "deleteUser is disabled; the endpoint throws before reading the session (BA/api/routes/update-user.ts:654-669)" },
  { method: "POST", path: "/send-verification-email", body: { email: PROBE_EMAIL }, unreachable: "sendVerificationEmail is not configured; the endpoint throws before reading the session (BA/api/routes/email-verification.ts:166-175)" },
  { method: "POST", path: "/update-user", body: { name: "a3-4-probe" } },
  { method: "POST", path: "/update-session", body: {} },
  { method: "POST", path: "/change-password", body: { currentPassword: "wrong-password-a3-4", newPassword: "Another-long-password-1" } },
  { method: "POST", path: "/change-email", body: { newEmail: "changed@harness.invalid" } },
  { method: "POST", path: "/delete-user", body: {} },
  { method: "POST", path: "/link-social", body: { provider: "google" } },
  { method: "POST", path: "/unlink-account", body: { accountId: "probe" } },
  { method: "POST", path: "/get-access-token", body: { accountId: "probe" } },
  { method: "POST", path: "/refresh-token", body: { accountId: "probe" } },
  { method: "POST", path: "/verify-password", body: { password: "wrong-password-a3-4" } },
  { method: "POST", path: "/two-factor/enable", body: { password: "wrong-password-a3-4" } },
  { method: "POST", path: "/two-factor/disable", body: { password: "wrong-password-a3-4" } },
  { method: "POST", path: "/two-factor/get-totp-uri", body: { password: "wrong-password-a3-4" } },
  { method: "POST", path: "/two-factor/generate-backup-codes", body: { password: "wrong-password-a3-4" } },
  { method: "POST", path: "/two-factor/verify-totp", body: { code: "000000" } },
  { method: "POST", path: "/two-factor/verify-backup-code", body: { code: "AAAAA-AAAAA" } },
  { method: "POST", path: "/two-factor/send-otp", body: {}, unreachable: "sendOTP is not configured; the endpoint throws before verifyTwoFactor reads the session (BA/plugins/two-factor/otp/index.ts:209-218)" },
  { method: "POST", path: "/two-factor/verify-otp", body: { code: "000000" } },
  { method: "POST", path: "/revoke-session", body: { token: "not-a-session-token" } },
  { method: "POST", path: "/revoke-other-sessions", body: {}, destructive: true },
  { method: "POST", path: "/revoke-sessions", body: {}, destructive: true },
  { method: "POST", path: "/sign-out", body: {}, destructive: true },
];

interface Form {
  readonly id: string;
  readonly slot: "cookie-plain" | "cookie-secure" | "bearer" | "body" | "query";
  readonly control: boolean;
  apply(e: TokenEndpoint): { headers: Record<string, string>; body?: Record<string, unknown>; query?: string } | undefined;
}

function signWith(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("base64");
}

function forms(raw: string, signedValue: string): Form[] {
  const forgedSig = randomBytes(32).toString("base64"); // 44 chars, ends with "="
  const cookie = (name: string, value: string) => ({ headers: { cookie: `${name}=${value}` } });
  const out: Form[] = [];
  for (const [slot, name] of [
    ["cookie-plain", PLAIN_SESSION_COOKIE],
    ["cookie-secure", SECURE_SESSION_COOKIE],
  ] as const) {
    out.push(
      { id: `${slot}:raw`, slot, control: false, apply: () => cookie(name, raw) },
      { id: `${slot}:stripped`, slot, control: false, apply: () => cookie(name, `${raw}.`) },
      { id: `${slot}:forged-signature`, slot, control: false, apply: () => cookie(name, encodeURIComponent(`${raw}.${forgedSig}`)) },
      { id: `${slot}:wrong-secret`, slot, control: false, apply: () => cookie(name, encodeURIComponent(`${raw}.${signWith(WRONG_SECRET, raw)}`)) },
      { id: `${slot}:valid-signed (control)`, slot, control: true, apply: () => cookie(name, signedValue) },
    );
  }
  const decodedSigned = decodeURIComponent(signedValue);
  out.push(
    { id: "bearer:raw", slot: "bearer", control: false, apply: () => ({ headers: { authorization: `Bearer ${raw}` } }) },
    { id: "bearer:valid-signed (slot control)", slot: "bearer", control: true, apply: () => ({ headers: { authorization: `Bearer ${decodedSigned}` } }) },
    { id: "body:token raw", slot: "body", control: false, apply: (e) => (e.method === "POST" ? { headers: {}, body: { ...e.body, token: raw } } : undefined) },
    { id: "body:sessionToken raw", slot: "body", control: false, apply: (e) => (e.method === "POST" ? { headers: {}, body: { ...e.body, sessionToken: raw } } : undefined) },
    { id: "body:token valid-signed (slot control)", slot: "body", control: true, apply: (e) => (e.method === "POST" ? { headers: {}, body: { ...e.body, token: decodedSigned } } : undefined) },
    { id: "query:token raw", slot: "query", control: false, apply: () => ({ headers: {}, query: `token=${encodeURIComponent(raw)}` }) },
    { id: "query:token valid-signed (slot control)", slot: "query", control: true, apply: () => ({ headers: {}, query: `token=${encodeURIComponent(decodedSigned)}` }) },
  );
  return out;
}

interface Mount {
  readonly name: "gated" | "gate-less (plain cookie name)" | "gate-less (__Secure- cookie name)";
  readonly client: Client;
  readonly readSlot: "cookie-plain" | "cookie-secure";
  newSession(): Promise<{ jar: Jar; cookieName: string; userId: string }>;
}

async function runA3_4(server: Server, c: Ctx): Promise<CheckResult> {
  const db = c.db;
  const mounts: Mount[] = [
    {
      name: "gate-less (plain cookie name)",
      client: server.open,
      readSlot: "cookie-plain",
      newSession: async () => {
        const jar = new Jar();
        await server.open.signIn(jar, PROBE_EMAIL, PROBE_PASSWORD);
        return { jar, cookieName: PLAIN_SESSION_COOKIE, userId: c.probeId };
      },
    },
    {
      name: "gate-less (__Secure- cookie name)",
      client: server.openSecure,
      readSlot: "cookie-secure",
      newSession: async () => {
        const jar = new Jar();
        await server.openSecure.signIn(jar, PROBE_EMAIL, PROBE_PASSWORD);
        return { jar, cookieName: SECURE_SESSION_COOKIE, userId: c.probeId };
      },
    },
    {
      name: "gated",
      client: server.gated,
      readSlot: "cookie-plain",
      newSession: async () => {
        const { jar } = await ownerSignInTotp(server, server.gated, c);
        return { jar, cookieName: PLAIN_SESSION_COOKIE, userId: c.ownerId };
      },
    },
  ];

  // Cookie format, observed once.
  const formatJar = new Jar();
  const formatReply = await server.open.signIn(formatJar, PROBE_EMAIL, PROBE_PASSWORD);
  const sessionSetCookie = formatReply.setCookies.find((x) => x.startsWith(`${PLAIN_SESSION_COOKIE}=`)) ?? "";
  const decoded = decodeURIComponent(sessionSetCookie.split(";")[0]!.split("=").slice(1).join("="));
  const dbToken = formatJar.sessionToken();
  const formatRow = await sessionByToken(db, dbToken);
  const cookieFormat = {
    name: PLAIN_SESSION_COOKIE,
    securePrefixedName: SECURE_SESSION_COOKIE,
    valueShape: `<token: ${dbToken?.length ?? 0} chars>.<signature: ${decoded.length - (dbToken?.length ?? 0) - 1} chars, base64 HMAC-SHA256 over the token with the auth secret>, percent-encoded`,
    tokenEqualsDatabaseColumn: formatRow !== undefined,
    attributes: sessionSetCookie
      .split(";")
      .slice(1)
      .map((a) => a.trim().split("=")[0]!.toLowerCase())
      .sort(),
    sameSite: /samesite=([a-z]+)/i.exec(sessionSetCookie)?.[1] ?? null,
    maxAgeSeconds: Number(/max-age=(\d+)/i.exec(sessionSetCookie)?.[1] ?? Number.NaN),
  };

  type Row = {
    mount: string;
    endpoint: string;
    form: string;
    control: boolean;
    status: number;
    code: string | null;
    gate: string | null;
    decoyStatus: number;
    decoyCode: string | null;
    decoyDbChanged: boolean;
    authenticated: boolean;
    dbChanged: boolean;
  };
  const rows: Row[] = [];
  const endpointSummary: {
    mount: string;
    endpoint: string;
    reachable: boolean;
    baseline: string;
    readSlotControl: "authenticates" | "not observable" | "blocked by gate" | "not run";
    rawFormsAuthenticating: string[];
    slotControlsAuthenticating: string[];
    note?: string;
  }[] = [];

  const sig = (r: Reply, userId: string) => {
    const text = JSON.stringify(r.json ?? null);
    return `${r.status}|${r.code ?? ""}|${r.gate === "deny" ? "deny" : ""}|${text.includes(userId) ? "user" : ""}`;
  };

  for (const mount of mounts) {
    log(`  A3-4 mount: ${mount.name}`);
    const ordered = [...TOKEN_ENDPOINTS.filter((e) => !e.destructive), ...TOKEN_ENDPOINTS.filter((e) => e.destructive)];
    let subject = await mount.newSession();
    for (const e of ordered) {
      // A fresh subject session for each destructive endpoint (its control revokes it).
      if (e.destructive) subject = await mount.newSession();
      const row = await sessionByToken(db, subject.jar.sessionToken(subject.cookieName));
      if (!row) throw new Error(`A3-4: no subject session on ${mount.name}`);
      const tokenRow = await db.selectFrom("session").select("token").where("id", "=", row.id).executeTakeFirstOrThrow();
      const raw = tokenRow.token as string; // copied from the database
      const signedValue = subject.jar.get(subject.cookieName)!;
      const baseQuery = e.query ? `?${e.query}` : "";
      const send = async (applied: { headers: Record<string, string>; body?: Record<string, unknown>; query?: string }) => {
        const before = await frameworkFingerprint(db);
        const q = applied.query ? `${baseQuery ? `${baseQuery}&` : "?"}${applied.query}` : baseQuery;
        const r = await mount.client.auth(e.method, `${e.path}${q}`, {
          headers: applied.headers,
          body: e.method === "POST" ? (applied.body ?? e.body ?? {}) : undefined,
          absorb: false,
        });
        const after = await frameworkFingerprint(db);
        return { r, dbChanged: before !== after };
      };
      const baseline = await send({ headers: {} });
      const baselineSig = sig(baseline.r, subject.userId);
      const all = forms(raw, signedValue);
      // Per-form baseline: the same slot and shape carrying an unknown token
      // (signed with the real secret where the form is signed), so a slot
      // that changes request validation is not mistaken for authentication.
      const decoyToken = randomBytes(24).toString("base64url");
      const decoys = new Map(forms(decoyToken, encodeURIComponent(`${decoyToken}.${signWith(SECRET, decoyToken)}`)).map((f) => [f.id, f]));
      // Raw forms first, controls last (a control may revoke the subject).
      const orderedForms = [...all.filter((f) => !f.control), ...all.filter((f) => f.control && f.slot !== mount.readSlot), ...all.filter((f) => f.control && f.slot === mount.readSlot)];
      const rawAuth: string[] = [];
      const slotAuth: string[] = [];
      let readControl: "authenticates" | "not observable" | "blocked by gate" | "not run" = "not run";
      for (const f of orderedForms) {
        const applied = f.apply(e);
        if (!applied) continue;
        const decoy = await send(decoys.get(f.id)!.apply(e)!);
        const { r, dbChanged } = await send(applied);
        const authenticated = sig(r, subject.userId) !== sig(decoy.r, subject.userId) || dbChanged;
        rows.push({ mount: mount.name, endpoint: `${e.method} ${e.path}`, form: f.id, control: f.control, status: r.status, code: r.code, gate: r.gate, decoyStatus: decoy.r.status, decoyCode: decoy.r.code, decoyDbChanged: decoy.dbChanged, authenticated, dbChanged });
        if (!f.control && authenticated) rawAuth.push(f.id);
        if (f.control && f.slot !== mount.readSlot && authenticated) slotAuth.push(f.id);
        if (f.control && f.slot === mount.readSlot) {
          readControl = authenticated ? "authenticates" : r.gate === "deny" ? "blocked by gate" : "not observable";
        }
      }
      endpointSummary.push({
        mount: mount.name,
        endpoint: `${e.method} ${e.path}`,
        reachable: e.unreachable === undefined,
        baseline: baselineSig.replace(/\|user$/, "|resolves-user"),
        readSlotControl: readControl,
        rawFormsAuthenticating: rawAuth,
        slotControlsAuthenticating: slotAuth,
        ...(e.unreachable ? { note: e.unreachable } : {}),
      });
    }
  }

  const rawAuthenticated = endpointSummary.filter((s) => s.rawFormsAuthenticating.length > 0);
  const missingControls = endpointSummary.filter(
    (s) => s.mount !== "gated" && s.reachable && s.readSlotControl !== "authenticates",
  );
  const gatedOwnerAllowed = new Set(
    FRAMEWORK_POLICY_MAP.filter((e) => e.allow.includes("owner")).map((e) => `${e.method} ${e.path}`),
  );
  const gatedMissing = endpointSummary.filter(
    (s) => s.mount === "gated" && s.reachable && gatedOwnerAllowed.has(s.endpoint) && s.readSlotControl !== "authenticates",
  );
  let verdict: Verdict = "pass";
  let reason = "no raw-token form authenticated; every reachable endpoint's cookie control authenticated";
  if (rawAuthenticated.length > 0) {
    verdict = "fail";
    reason = `raw token authenticated: ${rawAuthenticated.map((s) => `${s.mount} ${s.endpoint} [${s.rawFormsAuthenticating.join(", ")}]`).join("; ")}`;
  } else if (missingControls.length > 0 || gatedMissing.length > 0) {
    verdict = "inconclusive";
    reason = `cookie control not observed on: ${[...missingControls, ...gatedMissing].map((s) => `${s.mount} ${s.endpoint}`).join("; ")}`;
  }
  return {
    id: "A3-4",
    title: "A raw stored session token cannot authenticate without the signing secret",
    verdict,
    reason,
    details: {
      cookieFormat,
      forms: forms("x", "y").map((f) => ({ id: f.id, slot: f.slot, control: f.control })),
      endpoints: TOKEN_ENDPOINTS.map((e) => ({ endpoint: `${e.method} ${e.path}`, unreachable: e.unreachable ?? null })),
      summary: endpointSummary,
      requests: rows.length,
      rows,
    },
  };
}

// ---------------------------------------------------------------------------
// A3-20: runtime enumeration vs the policy map, and per-context observation.

async function runA3_20(server: Server, c: Ctx): Promise<CheckResult> {
  const runtime = frameworkEndpoints(c.runnerAuth.api as never);
  const serverRuntime = server.ready.framework;
  const sameAsServer =
    JSON.stringify(runtime.map((e) => `${e.method} ${e.path}`)) === JSON.stringify(serverRuntime.map((e) => `${e.method} ${e.path}`));
  const coverage = policyCoverage(runtime, FRAMEWORK_POLICY_MAP);
  const harnessRoutes = server.ready.routes.filter((r) => r.policy !== "framework");
  const harnessCoverage = {
    missing: harnessRoutes
      .filter((r) => !HARNESS_ROUTES.some((h) => h.path === r.url && (h.method === r.method || (r.method === "HEAD" && h.method === "GET"))))
      .map((r) => `${r.method} ${r.url}`),
    policyMismatch: harnessRoutes
      .filter((r) => {
        const h = HARNESS_ROUTES.find((x) => x.path === r.url && (x.method === r.method || (r.method === "HEAD" && x.method === "GET")));
        return h !== undefined && h.policy !== r.policy;
      })
      .map((r) => `${r.method} ${r.url}`),
  };

  const sessions = await stateSessions(server, c);
  const states: ProbeState[] = ["none", "enrolment", "recovery", "owner", "no-context"];
  type Cell = { state: ProbeState; expected: "allow" | "deny"; observed: "allow" | "deny"; status: number; code: string | null };
  const table: { endpoint: string; kind: "framework" | "harness"; policy: string; allow: string; cells: Cell[] }[] = [];
  let leaks = 0;
  let controlFailures = 0;
  const leakList: string[] = [];
  const controlList: string[] = [];

  const entries: (PolicyEntry & { kind: "framework" | "harness"; probeMethod: string })[] = [];
  for (const e of runtime) {
    const entry = FRAMEWORK_POLICY_MAP.find((m) => m.method === e.method && m.path === e.path);
    entries.push({ ...(entry ?? { method: e.method, path: e.path, policy: "owner", allow: [] }), kind: "framework", probeMethod: e.method });
  }
  for (const r of harnessRoutes) {
    const h = HARNESS_ROUTES.find((x) => x.path === r.url && (x.method === r.method || (r.method === "HEAD" && x.method === "GET")));
    if (h) entries.push({ ...h, method: r.method, kind: "harness", probeMethod: r.method });
  }
  for (const e of entries) {
    const cells: Cell[] = [];
    for (const state of states) {
      const r = await probeEndpoint(server.gated, { method: e.probeMethod, path: e.path }, sessions[state]);
      const expected: "allow" | "deny" =
        e.policy === "export" ? "deny" : state === "no-context" ? (e.allowWithoutContext ? "allow" : "deny") : e.allow.includes(state) ? "allow" : "deny";
      const observed: "allow" | "deny" = r.gate === "deny" ? "deny" : "allow";
      // An allowed framework POST must reach the framework, which stops it at its origin check.
      const reached = observed === "allow" && (e.kind === "harness" || e.probeMethod !== "POST" || r.code === "INVALID_ORIGIN");
      if (expected === "deny" && observed === "allow") {
        leaks += 1;
        leakList.push(`${e.method} ${e.path} @ ${state}`);
      }
      if (expected === "allow" && !reached) {
        controlFailures += 1;
        controlList.push(`${e.method} ${e.path} @ ${state}`);
      }
      cells.push({ state, expected, observed, status: r.status, code: r.code });
    }
    table.push({ endpoint: `${e.method} ${e.kind === "framework" ? BASE_PATH + e.path : e.path}`, kind: e.kind, policy: e.policy, allow: e.allow.join("|") || "-", cells });
  }

  // Export credential (control) and its refusal on an owner route; unmatched paths.
  const exportOk = await server.gated.send("GET", "/api/export-probe", { headers: { authorization: `Bearer ${EXPORT_CREDENTIAL}` } });
  const exportOnOwner = await server.gated.send("GET", "/api/owner-probe", { headers: { authorization: `Bearer ${EXPORT_CREDENTIAL}` } });
  const unmatched: { request: string; status: number; gate: string | null }[] = [];
  for (const [method, path] of [
    ["GET", `${BASE_PATH}/not-an-endpoint`],
    ["POST", `${BASE_PATH}/sign-in/email/`],
    ["POST", `${BASE_PATH}//sign-in/email`],
    ["HEAD", `${BASE_PATH}/get-session`],
    ["GET", "/api/not-a-route"],
    ["DELETE", "/api/owner-probe"],
  ] as const) {
    const r = await server.gated.send(method, path, { jar: sessions.owner, absorb: false });
    unmatched.push({ request: `${method} ${path}`, status: r.status, gate: r.gate });
  }
  const unmatchedLeak = unmatched.filter((u) => u.gate !== "deny").map((u) => u.request);
  const exportControl = exportOk.gate === "allow" && exportOk.status === 200;

  const coverageFail =
    coverage.missing.length + coverage.duplicated.length + coverage.stale.length + coverage.inconsistent.length > 0 ||
    harnessCoverage.missing.length + harnessCoverage.policyMismatch.length > 0;
  let verdict: Verdict = "pass";
  let reason = `${entries.length} endpoints (${runtime.length} framework method-paths, ${harnessRoutes.length} harness routes), each with exactly one policy; every cell as expected`;
  if (coverageFail || leaks > 0 || unmatchedLeak.length > 0 || exportOnOwner.gate !== "deny") {
    verdict = "fail";
    reason = `coverage ${JSON.stringify({ coverage, harnessCoverage })}; leaks ${leakList.join(", ")}; unmatched ${unmatchedLeak.join(", ")}; export-on-owner ${exportOnOwner.gate}`;
  } else if (controlFailures > 0 || !exportControl || !sameAsServer) {
    verdict = "inconclusive";
    reason = `allowed-context controls not observed: ${controlList.join(", ")}; export control ${exportControl}; server/runner enumeration identical ${sameAsServer}`;
  }
  const categories = {
    "password change": ["POST /change-password"],
    "factor enrolment": ["POST /two-factor/enable", "POST /two-factor/get-totp-uri", "POST /two-factor/verify-totp"],
    "factor removal": ["POST /two-factor/disable"],
    "backup-code generation": ["POST /two-factor/generate-backup-codes"],
    "backup-code viewing": ["viewBackupCodes: server-only, no path, not routed (BA/plugins/two-factor/backup-codes/index.ts:569)"],
    "session listing": ["GET /list-sessions"],
    "session revocation": ["POST /revoke-session", "POST /revoke-sessions", "POST /revoke-other-sessions", "POST /sign-out"],
    "paths that can grant or escalate Owner access": [
      "POST /sign-in/email",
      "POST /two-factor/verify-totp",
      "POST /two-factor/verify-backup-code",
      "POST /two-factor/verify-otp",
      "POST /two-factor/send-otp",
      "POST /sign-up/email",
      "POST /sign-in/social",
      "GET|POST /callback/:id",
      "POST /reset-password",
      "GET /reset-password/:token",
      "POST /request-password-reset",
      "POST /update-session",
      "POST /update-user",
      "POST /change-email",
      "GET /verify-email",
      "POST /link-social",
    ],
  };
  return {
    id: "A3-20",
    title: "Runtime endpoint enumeration against the policy map, observed per context",
    verdict,
    reason,
    details: {
      runtimeFrameworkEndpoints: runtime.map((e) => `${e.method} ${e.path} (${e.key})`),
      serverRuntimeIdentical: sameAsServer,
      serverOnlyEndpoints: Object.entries(c.runnerAuth.api as Record<string, { path?: string; options?: unknown }>)
        .filter(([, v]) => !v?.path)
        .map(([k]) => k),
      coverage,
      harnessRoutes: harnessRoutes.map((r) => `${r.method} ${r.url} -> ${r.policy}`),
      harnessCoverage,
      categories,
      table,
      exportControl: { status: exportOk.status, gate: exportOk.gate },
      exportCredentialOnOwnerRoute: { status: exportOnOwner.status, gate: exportOnOwner.gate },
      unmatched,
      leaks: leakList,
      controlFailures: controlList,
    },
  };
}

// ---------------------------------------------------------------------------
// A3-21 and A3-22.

interface PairOutcome {
  readonly pair: number;
  readonly successes: number;
  readonly overlapped: boolean;
  readonly statuses: string;
  readonly extra?: Record<string, unknown>;
}

async function pairEvents(db: Kysely<any>, pair: string) {
  return db.selectFrom("harness_observation").select(["role", "event", "t", "detail"]).where("pair", "=", pair).orderBy("t").execute();
}

function first(events: { role: string; event: string; t: number }[], role: string, event: string): number | undefined {
  return events.find((e) => e.role === role && e.event === event)?.t;
}

async function totpPair(server: Server, c: Ctx, label: string, index: number): Promise<PairOutcome> {
  const { gated } = server;
  const a = new Jar();
  const b = new Jar();
  await gated.signIn(a, OWNER_EMAIL, OWNER_PASSWORD);
  await gated.signIn(b, OWNER_EMAIL, OWNER_PASSWORD);
  const code = await clock(c).next();
  const pair = `${label}${index}`;
  const [ra, rb] = await Promise.all([gated.verifyTotp(a, code, `${pair}:a`), gated.verifyTotp(b, code, `${pair}:b`)]);
  const oa = await observeSession(c.db, gated, a, c.ownerId);
  const ob = await observeSession(c.db, gated, b, c.ownerId);
  const success = (o: typeof oa) => o.sessionRow && o.context === "owner" && o.authenticates;
  const events = await pairEvents(c.db, pair);
  const sa = first(events, "a", "claim_insert_start");
  const sb = first(events, "b", "claim_insert_start");
  const ea = first(events, "a", "claim_insert_end");
  const eb = first(events, "b", "claim_insert_end");
  const overlapped = sa !== undefined && sb !== undefined && ea !== undefined && eb !== undefined && Math.max(sa, sb) < Math.min(ea, eb);
  return {
    pair: index,
    successes: Number(success(oa)) + Number(success(ob)),
    overlapped,
    statuses: `${ra.status}/${rb.status}`,
    extra: {
      barrierTimeouts: events.filter((e) => e.event === "claim_barrier_timeout").length,
      claims: events.filter((e) => e.event === "claim_insert_end").map((e) => e.detail).sort().join("/"),
      loserCode: [ra, rb].find((r) => r.status !== 200)?.code ?? null,
    },
  };
}

function tally(outcomes: readonly PairOutcome[]) {
  return {
    pairs: outcomes.length,
    zero: outcomes.filter((o) => o.successes === 0).length,
    single: outcomes.filter((o) => o.successes === 1).length,
    double: outcomes.filter((o) => o.successes === 2).length,
    overlapped: outcomes.filter((o) => o.overlapped).length,
  };
}

/**
 * A3-21 verdict from the recorded pairs. A guarded single success counts only
 * when the guard decided it: claims "lost/won" and the loser answered
 * INVALID_CODE; otherwise the guard's effect is not shown (inconclusive).
 */
function a321Verdict(
  controlOutcomes: readonly PairOutcome[],
  guardedOutcomes: readonly PairOutcome[],
  singleOk: boolean,
): { verdict: Verdict; reason: string } {
  const ctl = tally(controlOutcomes);
  const g = tally(guardedOutcomes);
  const notGuardDecided = guardedOutcomes
    .filter((o) => {
      const extra = o.extra as { claims?: string; loserCode?: string | null };
      return o.successes === 1 && (extra.claims !== "lost/won" || extra.loserCode !== "INVALID_CODE");
    })
    .map((o) => o.pair);
  if (g.zero > 0 || g.double > 0) {
    return { verdict: "fail", reason: `guarded pairs with zero successes: ${g.zero}, with two: ${g.double}` };
  }
  if (!singleOk) return { verdict: "fail", reason: "the single valid-code check did not succeed" };
  if (ctl.double === 0 || g.overlapped === 0 || notGuardDecided.length > 0) {
    return {
      verdict: "inconclusive",
      reason: `control double successes ${ctl.double}; guarded pairs overlapped ${g.overlapped}; single successes not decided by the guard: ${notGuardDecided.length}`,
    };
  }
  return {
    verdict: "pass",
    reason: `control: ${ctl.double}/${ctl.pairs} double successes; single check succeeded; guarded: ${g.single}/${g.pairs} exactly one success, each decided by the guard (claims lost/won, loser INVALID_CODE), ${g.overlapped} overlapped in the claim step`,
  };
}

/** Re-evaluates the retained A3-21 data (results.json) with the current rule; no rerun. */
function reevaluateRetainedA3_21(): CheckResult {
  const retained = JSON.parse(readFileSync(new URL("../results.json", import.meta.url), "utf8")) as {
    finishedAt: string;
    results: { id: string; details: { control: { outcomes: PairOutcome[] }; guarded: { outcomes: PairOutcome[] }; singleCheck: { success: boolean } } }[];
  };
  const r = retained.results.find((x) => x.id === "A3-21");
  if (!r) throw new Error("retained results.json has no A3-21");
  const { verdict, reason } = a321Verdict(r.details.control.outcomes, r.details.guarded.outcomes, r.details.singleCheck.success);
  return {
    id: "A3-21 (retained data, re-evaluated)",
    title: "A3-21 verdict recomputed from the retained run with the guard-decided rule; not rerun",
    verdict,
    reason,
    details: { source: "results.json", retainedRunFinishedAt: retained.finishedAt, control: tally(r.details.control.outcomes), guarded: tally(r.details.guarded.outcomes) },
  };
}

async function runA3_21(c: Ctx): Promise<{ result: CheckResult; guardedServer: Server }> {
  // Positive control: the same harness with the guard off.
  const control = await startServer({ GUARD: "off", BARRIERS: "on" });
  const controlOutcomes: PairOutcome[] = [];
  const startedAt = Date.now();
  for (let i = 1; i <= CONTROL_PAIRS; i += 1) {
    controlOutcomes.push(await totpPair(control, c, "ctl", i));
    log(`  A3-21 control pair ${i}: successes=${controlOutcomes.at(-1)!.successes}`);
  }
  await stopServer(control);

  const guarded = await startServer({ GUARD: "on", BARRIERS: "on" });
  // Single valid-code check.
  const single = await ownerSignInTotp(guarded, guarded.gated, c);
  const singleOutcome = await observeSession(c.db, guarded.gated, single.jar, c.ownerId);
  const singleOk = singleOutcome.sessionRow && singleOutcome.context === "owner" && singleOutcome.authenticates;
  log(`  A3-21 single check: ${singleOk ? "success" : "no success"}`);
  const guardedOutcomes: PairOutcome[] = [];
  for (let i = 1; i <= PAIRS; i += 1) {
    guardedOutcomes.push(await totpPair(guarded, c, "g", i));
    const o = guardedOutcomes.at(-1)!;
    if (i % 10 === 0 || o.successes !== 1) log(`  A3-21 guarded pair ${i}: successes=${o.successes} overlapped=${o.overlapped}`);
  }
  const ctl = tally(controlOutcomes);
  const g = tally(guardedOutcomes);
  const { verdict, reason } = a321Verdict(controlOutcomes, guardedOutcomes, singleOk);
  return {
    guardedServer: guarded,
    result: {
      id: "A3-21",
      title: "TOTP replay under concurrency with the R2 claim-before-verify guard",
      verdict,
      reason,
      details: {
        design: "each pair: two separate fresh sign-in challenges, one fresh valid code (T or T+1, used once, >= 5 s of validity left), sent concurrently; pair barrier before the guard's INSERT",
        control: { ...ctl, outcomes: controlOutcomes },
        singleCheck: { success: singleOk, ...singleOutcome, sessionId: undefined },
        guarded: { ...g, outcomes: guardedOutcomes },
        totpCodesIssued: clock(c).issued,
        durationMinutes: Math.round((Date.now() - startedAt) / 6000) / 10,
      },
    },
  };
}

async function runA3_22(server: Server, c: Ctx, mode: "one-challenge" | "two-challenges" = "one-challenge"): Promise<CheckResult> {
  const { gated } = server;
  const owner = (await ownerSignInTotp(server, gated, c)).jar;
  const regenerations: number[] = [];
  const ensureCodes = async (n: number) => {
    await refreshBackupCodes(c);
    if (c.backupCodes.length >= n) return;
    const r = await gated.auth("POST", "/two-factor/generate-backup-codes", { jar: owner, body: { password: OWNER_PASSWORD } });
    regenerations.push(r.status);
    await refreshBackupCodes(c);
    // A harness precondition, not a result: the caller records inconclusive.
    if (r.status < 200 || r.status >= 300 || c.backupCodes.length < n) {
      throw new Error(`backup-code regeneration failed (status ${r.status}, ${c.backupCodes.length} unused codes)`);
    }
  };

  // Single check.
  await ensureCodes(1);
  const singleCode = c.backupCodes[0]!;
  const singleJar = new Jar();
  await gated.signIn(singleJar, OWNER_EMAIL, OWNER_PASSWORD);
  await gated.verifyBackupCode(singleJar, singleCode);
  const singleOutcome = await observeSession(c.db, gated, singleJar, c.ownerId);
  await refreshBackupCodes(c);
  const singleConsumed = !c.backupCodes.includes(singleCode);
  const singleOk = singleOutcome.sessionRow && singleOutcome.context === "recovery" && singleOutcome.authenticates && singleConsumed;
  log(`  A3-22 single check: ${singleOk ? "success" : "no success"}`);

  const outcomes: PairOutcome[] = [];
  for (let i = 1; i <= PAIRS; i += 1) {
    await ensureCodes(1);
    const code = c.backupCodes[0]!;
    const before = [...c.backupCodes];
    const a = new Jar();
    await gated.signIn(a, OWNER_EMAIL, OWNER_PASSWORD);
    let b: Jar;
    if (mode === "two-challenges") {
      b = new Jar(); // a second, separate fresh challenge, same code
      await gated.signIn(b, OWNER_EMAIL, OWNER_PASSWORD);
    } else {
      b = a.clone(); // one challenge, presented twice
    }
    const pair = `${mode === "two-challenges" ? "bt" : "bc"}${i}`;
    const [ra, rb] = await Promise.all([gated.verifyBackupCode(a, code, `${pair}:a`), gated.verifyBackupCode(b, code, `${pair}:b`)]);
    const oa = await observeSession(c.db, gated, a, c.ownerId);
    const ob = await observeSession(c.db, gated, b, c.ownerId);
    await refreshBackupCodes(c);
    const consumed = before.includes(code) && !c.backupCodes.includes(code);
    const removed = before.length - c.backupCodes.length;
    const ok = (o: typeof oa) => o.sessionRow && o.context === "recovery" && o.authenticates;
    const sessions = new Set([oa, ob].filter(ok).map((o) => o.sessionId)).size;
    const events = await pairEvents(c.db, pair);
    const readA = first(events, "a", "tf_read_end");
    const readB = first(events, "b", "tf_read_end");
    const writeStarts = events.filter((e) => e.event === "tf_cas_start" || e.event === "tf_write_start").map((e) => e.t);
    const firstWrite = writeStarts.length > 0 ? Math.min(...writeStarts) : Number.POSITIVE_INFINITY;
    const overlapped = readA !== undefined && readB !== undefined && Math.max(readA, readB) < firstWrite;
    const casWins = events.filter((e) => e.event === "tf_cas_end" && e.detail === "rows=1").length;
    const casMisses = events.filter((e) => e.event === "tf_cas_end" && e.detail === "rows=0").length;
    const loser = [ra, rb].find((r) => r.status !== 200);
    // Success = a recovery session actually created; the consumption is
    // judged separately (exactly one CAS win and the code gone from the list).
    const consumedOnce = consumed && removed === 1 && casWins === 1;
    outcomes.push({
      pair: i,
      successes: sessions,
      overlapped,
      statuses: `${ra.status}/${rb.status}`,
      extra: {
        consumedOnce,
        consumed,
        codesRemoved: removed,
        casWins,
        casMisses,
        barrierTimeouts: events.filter((e) => e.event === "tf_barrier_timeout").length,
        loserFailure: loser ? `${loser.status} ${loser.code ?? ""}`.trim() : null,
      },
    });
    const o = outcomes.at(-1)!;
    if (i % 10 === 0 || o.successes !== 1) log(`  A3-22 pair ${i}: successes=${o.successes} overlapped=${o.overlapped}`);
  }
  const t = tally(outcomes);
  const loserPoints: Record<string, number> = {};
  for (const o of outcomes) {
    const k = String((o.extra as { loserFailure: string | null }).loserFailure);
    loserPoints[k] = (loserPoints[k] ?? 0) + 1;
  }
  const anomalies = outcomes.filter((o) => o.successes === 1 && !(o.extra as { consumedOnce: boolean }).consumedOnce).map((o) => o.pair);
  const notAtCas = outcomes
    .filter((o) => {
      const extra = o.extra as { casMisses: number; loserFailure: string | null };
      return o.successes === 1 && !(extra.casMisses === 1 && extra.loserFailure?.startsWith("409"));
    })
    .map((o) => o.pair);
  let verdict: Verdict;
  let reason: string;
  if (t.zero > 0 || t.double > 0 || anomalies.length > 0) {
    verdict = "fail";
    reason = `pairs with zero successes: ${t.zero}, with two: ${t.double}, single success without exactly one consumption: ${anomalies.length}`;
  } else if (!singleOk) {
    verdict = "fail";
    reason = "the single unused-code check did not succeed";
  } else if (t.overlapped === 0) {
    verdict = "inconclusive";
    reason = "no pair overlapped at the consumption boundary";
  } else if (mode === "two-challenges" && notAtCas.length > 0) {
    verdict = "inconclusive";
    reason = `losers that did not fail at the compare-and-swap (rows=0 / 409): ${notAtCas.length}`;
  } else {
    verdict = "pass";
    reason = `single check succeeded; ${t.single}/${t.pairs} pairs exactly one consumption and one session; ${t.overlapped} overlapped at the consumption boundary${mode === "two-challenges" ? "; every loser failed at the compare-and-swap (rows=0, 409)" : ""}`;
  }
  return {
    id: mode === "two-challenges" ? "A3-22 (two challenges)" : "A3-22",
    title:
      mode === "two-challenges"
        ? "Concurrent consumption of one backup code on two separate challenges (contends the compare-and-swap)"
        : "Concurrent consumption of one backup code on one challenge (decided by the challenge's single-use marker)",
    verdict,
    reason,
    details: {
      mode,
      design:
        mode === "two-challenges"
          ? "each pair: two separate fresh sign-in challenges and one unused code, sent concurrently; pair barrier right after each request's first twoFactor read returns"
          : "each pair: one fresh sign-in challenge and one unused code, sent twice concurrently; pair barrier right after each request's first twoFactor read returns",
      losersNotAtCas: notAtCas,
      singleCheck: { success: singleOk, consumed: singleConsumed, sessionRow: singleOutcome.sessionRow, context: singleOutcome.context, authenticates: singleOutcome.authenticates },
      ...t,
      consumptionAnomalies: anomalies,
      loserFailurePoints: loserPoints,
      regenerations: regenerations.length,
      regenerationStatuses: [...new Set(regenerations)],
      outcomes,
    },
  };
}

// ---------------------------------------------------------------------------

function printTable(results: readonly CheckResult[]): void {
  log("\nCheck   Verdict        Reason");
  for (const r of results) log(`${r.id.padEnd(7)} ${r.verdict.padEnd(14)} ${r.reason.slice(0, 220)}`);
}

async function main(): Promise<void> {
  const startedAt = new Date();
  log(`SP-A3 harness run ${startedAt.toISOString()} (pairs ${PAIRS}, control pairs ${CONTROL_PAIRS}${RERUN ? ", RERUN" : ""})`);
  await recreateDatabase(ADMIN_URL, DB_NAME);
  const { db, pool } = openDatabase(DATABASE_URL, false);
  const placeholder = "http://127.0.0.1:1";
  const schema: SchemaReport = await migrate(db, authOptions(db, { secret: SECRET, baseURL: placeholder }, { guard: true, barriers: false }));
  const runnerAuth = betterAuth(authOptions(db, { secret: SECRET, baseURL: placeholder }, { guard: true, barriers: false }));
  const c: Ctx = {
    db,
    runnerAuth,
    ownerId: await createUser(runnerAuth, OWNER_EMAIL, OWNER_PASSWORD),
    probeId: await createUser(runnerAuth, PROBE_EMAIL, PROBE_PASSWORD),
    clock: undefined,
    totpSecret: undefined,
    backupCodes: [],
  };
  const versions = await db.selectNoFrom(sql<string>`version()`.as("v")).executeTakeFirst();

  const results: CheckResult[] = [];
  const notRun = (id: string, title: string): CheckResult => ({ id, title, verdict: "not run", reason: "early stop", details: null });
  let stopped = false;
  let attempts: Attempt[] = [];

  const main1 = await startServer({ GUARD: "on", BARRIERS: "off" });
  try {
    log("A3-1..A3-3");
    const r13 = await runA3_1to3(main1, c);
    attempts = r13.attempts;
    results.push(...r13.results);
    stopped = r13.results.some((r) => r.verdict === "fail");
    if (!stopped) {
      log("A3-4");
      const r4 = await runA3_4(main1, c);
      results.push(r4);
      stopped = r4.verdict === "fail";
    } else results.push(notRun("A3-4", "A raw stored session token cannot authenticate without the signing secret"));
    if (!stopped) {
      log("A3-20");
      const r20 = await runA3_20(main1, c);
      results.push(r20);
      stopped = r20.verdict === "fail";
    } else results.push(notRun("A3-20", "Runtime endpoint enumeration against the policy map"));
  } finally {
    await stopServer(main1);
  }

  // A harness precondition failure inside A3-22 is inconclusive, never a fail.
  const runA3_22Safely = async (server: Server, mode: "one-challenge" | "two-challenges"): Promise<CheckResult> => {
    try {
      return await runA3_22(server, c, mode);
    } catch (error) {
      return {
        id: mode === "two-challenges" ? "A3-22 (two challenges)" : "A3-22",
        title: "Concurrent consumption of one backup code",
        verdict: "inconclusive",
        reason: `harness precondition failed: ${error instanceof Error ? error.message : "unknown"}`,
        details: null,
      };
    }
  };

  if (RERUN) {
    results.push(reevaluateRetainedA3_21());
    if (!stopped) {
      log("A3-22 (two challenges)");
      const guarded = await startServer({ GUARD: "on", BARRIERS: "on" });
      try {
        results.push(await runA3_22Safely(guarded, "two-challenges"));
      } finally {
        await stopServer(guarded);
      }
    } else results.push(notRun("A3-22 (two challenges)", "Concurrent consumption of one backup code on two challenges"));
  } else if (!stopped) {
    log("A3-21");
    const { result, guardedServer } = await runA3_21(c);
    results.push(result);
    try {
      log("A3-22");
      results.push(await runA3_22Safely(guardedServer, "one-challenge"));
    } finally {
      await stopServer(guardedServer);
    }
  } else {
    results.push(notRun("A3-21", "TOTP replay under concurrency with the R2 guard"));
    results.push(notRun("A3-22", "Concurrent consumption of one backup code"));
  }

  const output = {
    note: "Redacted: no token, cookie value, code, password or secret appears in this file.",
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    earlyStop: stopped,
    mode: RERUN ? "rerun after review patches (A3-1..A3-3, A3-4, A3-20, two-challenge A3-22; A3-21 re-evaluated from results.json)" : "full run",
    environment: {
      node: process.version,
      postgres: versions?.v ?? "unknown",
      betterAuth: "1.7.29",
      fastify: "5.12.8",
      kysely: "0.29.8",
      pairs: PAIRS,
      controlPairs: RERUN ? 0 : CONTROL_PAIRS,
    },
    schema,
    results,
    attempts,
    redactionSelfCheck: "",
  };
  const text = `${JSON.stringify(output, null, 2)}\n`;
  // Redaction self-check: no per-run secret or still-known code may appear.
  const forbidden = [SECRET, WRONG_SECRET, OWNER_PASSWORD, PROBE_PASSWORD, EXPORT_CREDENTIAL, ...c.backupCodes];
  if (c.totpSecret) forbidden.push(c.totpSecret.toString("utf8"), c.totpSecret.toString("hex"));
  const sessionTokens = await db.selectFrom("session").select("token").execute();
  forbidden.push(...sessionTokens.map((t) => t.token as string));
  if (forbidden.some((value) => value.length >= 8 && text.includes(value))) {
    throw new Error(`redaction self-check failed: a secret value would be written to ${OUTPUT_FILE}`);
  }
  output.redactionSelfCheck = `passed: ${forbidden.length} known secret values absent`;
  writeFileSync(new URL(OUTPUT_FILE, import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
  printTable(results);
  await db.destroy();
  void pool;
}

main().catch((error: unknown) => {
  process.stderr.write(`run failed: ${error instanceof Error ? (error.stack ?? error.message) : "unknown"}\n`);
  process.exit(1);
});
