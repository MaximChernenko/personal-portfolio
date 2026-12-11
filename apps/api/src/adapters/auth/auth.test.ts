// The Better Auth configuration (story 7.1; AD-14, Boundaries "Config"):
// every setting the story fixes, read from the instance's own options.
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import {
  AUTH_BASE_PATH,
  authCookieNames,
  CLIENT_IP_HEADER,
  createAuth,
  SESSION_LIFETIME_SECONDS,
} from "./auth.js";

const pool = new pg.Pool({ connectionString: "postgres://x@127.0.0.1:9/x" });
const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool }) });
afterAll(() => db.destroy());

const auth = createAuth({
  db,
  secret: "s".repeat(32),
  origin: "https://cms.example.org",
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
    expect(options.telemetry).toEqual({ enabled: false });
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
    });
    expect(await authCookieNames(local)).toEqual({
      session: "better-auth.session_token",
      twoFactor: "better-auth.two_factor",
    });
  });
});
