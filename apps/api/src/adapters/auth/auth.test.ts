// The Better Auth configuration (story 7.1; AD-14, Boundaries "Config"):
// every setting the story fixes, read from the instance's own options. Story
// 7.4: the rate limiter (database storage, framework defaults, a required
// switch that production sets from a code constant), IPv6 /64 grouping and
// the two-factor lockout at the framework defaults.
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { AUTH_RATE_LIMIT } from "#api/production.js";
import {
  ACCOUNT_LOCKOUT,
  AUTH_BASE_PATH,
  authCookieNames,
  CLIENT_IP_HEADER,
  createAuth,
  IPV6_SUBNET,
  RATE_LIMIT_SETTINGS,
  SESSION_LIFETIME_SECONDS,
} from "./auth.js";

const pool = new pg.Pool({ connectionString: "postgres://x@127.0.0.1:9/x" });
const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool }) });
afterAll(() => db.destroy());

const auth = createAuth({
  db,
  secret: "s".repeat(32),
  origin: "https://cms.example.org",
  rateLimit: AUTH_RATE_LIMIT,
});
const options = auth.options;

describe("createAuth", () => {
  it("email/password without sign-up, and the two-factor plugin only", () => {
    expect(options.emailAndPassword).toEqual({
      enabled: true,
      disableSignUp: true,
    });
    expect(options.plugins?.map((plugin) => plugin.id)).toEqual(["two-factor"]);
    const twoFactor = options.plugins?.[0] as {
      options?: { backupCodeOptions?: { storeBackupCodes?: unknown } };
    };
    expect(twoFactor.options?.backupCodeOptions?.storeBackupCodes).toBe(
      "encrypted",
    );
    expect("socialProviders" in options).toBe(false);
  });

  it("fixed 12 h sessions: no refresh, no cookie cache", () => {
    expect(SESSION_LIFETIME_SECONDS).toBe(43_200);
    expect(options.session).toEqual({
      expiresIn: 43_200,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    });
  });

  it("trusts its own origin only, keeps the origin check on and reads the IP from one header", () => {
    expect(options.baseURL).toBe("https://cms.example.org");
    expect(options.basePath).toBe(AUTH_BASE_PATH);
    expect(options.trustedOrigins).toEqual(["https://cms.example.org"]);
    expect(options.advanced?.disableOriginCheck).toBe(false);
    expect(options.advanced?.ipAddress?.ipAddressHeaders).toEqual([
      CLIENT_IP_HEADER,
    ]);
    expect(options.advanced?.ipAddress).not.toHaveProperty("trustedProxies");
    expect(options.telemetry).toEqual({ enabled: false });
  });

  it("rate limiting: on in production (a code constant), database storage, the framework defaults (story 7.4)", async () => {
    expect(AUTH_RATE_LIMIT).toBe(true);
    expect(RATE_LIMIT_SETTINGS).toEqual({
      storage: "database",
      window: 10,
      max: 100,
    });
    expect(options.rateLimit).toEqual({
      enabled: true,
      storage: "database",
      window: 10,
      max: 100,
    });
    // No custom rules or storage: the framework's own path rules apply
    // (`/sign-in*` and `/two-factor/*`: 3 per 10 s).
    expect(options.rateLimit).not.toHaveProperty("customRules");
    expect(options.rateLimit).not.toHaveProperty("customStorage");
    const context = await auth.$context;
    expect(context.rateLimit).toMatchObject({
      enabled: true,
      storage: "database",
      window: 10,
      max: 100,
    });
    const twoFactor = options.plugins?.[0] as {
      rateLimit?: {
        window: number;
        max: number;
        pathMatcher(path: string): boolean;
      }[];
    };
    expect(twoFactor.rateLimit).toHaveLength(1);
    expect(twoFactor.rateLimit?.[0]).toMatchObject({ window: 10, max: 3 });
    expect(
      twoFactor.rateLimit?.[0].pathMatcher("/two-factor/verify-totp"),
    ).toBe(true);
  });

  it("the switch is required and never defaults from the environment", async () => {
    const off = createAuth({
      db,
      secret: "s".repeat(32),
      origin: "https://cms.example.org",
      rateLimit: false,
    });
    expect((await off.$context).rateLimit.enabled).toBe(false);
    expect(() =>
      createAuth({
        db,
        secret: "s".repeat(32),
        origin: "https://cms.example.org",
        rateLimit: undefined as unknown as boolean,
      }),
    ).toThrow(/^the rate-limit switch is required$/);
  });

  it("groups IPv6 clients by /64 and locks the factor at the framework defaults (story 7.4)", () => {
    expect(IPV6_SUBNET).toBe(64);
    expect(options.advanced?.ipAddress?.ipv6Subnet).toBe(64);
    expect(ACCOUNT_LOCKOUT).toEqual({
      enabled: true,
      maxFailedAttempts: 10,
      durationSeconds: 900,
    });
    const twoFactor = options.plugins?.[0] as {
      options?: { accountLockout?: unknown };
    };
    expect(twoFactor.options?.accountLockout).toEqual({
      enabled: true,
      maxFailedAttempts: 10,
      durationSeconds: 900,
    });
  });

  it("installs the replay guard and the stamp writer", () => {
    expect(typeof options.hooks?.before).toBe("function");
    expect(typeof options.hooks?.after).toBe("function");
  });

  it("uses __Secure- cookie names on https and plain ones on http", async () => {
    expect(await authCookieNames(auth)).toEqual({
      session: "__Secure-better-auth.session_token",
      twoFactor: "__Secure-better-auth.two_factor",
    });
    const local = createAuth({
      db,
      secret: "s".repeat(32),
      origin: "http://localhost:3001",
      rateLimit: false,
    });
    expect(await authCookieNames(local)).toEqual({
      session: "better-auth.session_token",
      twoFactor: "better-auth.two_factor",
    });
  });
});
