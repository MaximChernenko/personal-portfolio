// The browser tests' server (story 8.1, Owner Decision D3). Test-only, like
// everything under src/testing/: excluded from the production build and
// compiled on its own by `pnpm --filter @portfolio/api build:e2e`
// (tsconfig.e2e.json, into the gitignored e2e-dist/). It runs only with the
// `e2e` import condition, which maps `#api/*` to e2e-dist/:
//
//   node --conditions=e2e apps/api/e2e-dist/testing/e2e-server.js \
//     --port 3101 --origin http://localhost:3101 --cms apps/cms/out --seed all
//
// It is the test composition root (test-app.ts) on real PostgreSQL, serving
// the built CMS export exactly as production does (cms-static.ts, the CSP of
// security-headers.ts), with production's rate limiter (`AUTH_RATE_LIMIT`),
// the two-factor lockout, the TOTP replay claims and one trusted proxy hop,
// so each test picks its own limiter key with `X-Forwarded-For`:
//
// - its own `pf_test_*` database on TEST_DATABASE_ADMIN_URL (the harness's
//   checks apply), migrated, then dropped on SIGTERM or SIGINT;
// - an Owner enrolled through the admin CLI's command, in-process;
// - with `--seed all`, one Project per Content State: a Draft (untitled)
//   through the public test route, the others through `seedProject`;
//   `--seed empty` seeds nothing;
// - two probes under `/__test/e2e/`: `POST totp-code` hands out an
//   authenticator code for now that no one has used (never the enrolment's
//   claimed code), and `POST backup-code` the next unused backup code. Each
//   code is handed out once; when none is left the probe answers 409.
// - one seeding probe, `POST /__test/e2e/seed-project` (story 8.8): a
//   Project in a published state with a given slug, through `seedProject`,
//   so the Preview parity specs can mirror the site fixture's slugs;
// - `--public-site-origin` (default `TEST_PUBLIC_SITE_ORIGIN`): Preview's
//   public origin, the static site host in the browser tests.
//
// Startup failure prints one line and exits 1. Nothing here is reachable
// from production: no route, flag or variable of the production root selects
// it (src/testing/isolation.test.ts).
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { projectSaveSchema, slugSchema } from "@portfolio/contracts";
import type { FastifyPluginAsync } from "fastify";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import {
  migrate,
  MIGRATIONS_DIR,
  MIGRATOR_ROLE,
} from "#api/adapters/db/migrator.js";
import {
  ADMIN_ROLE,
  API_ROLE,
  createTestDatabase,
  setup,
  type TestDatabase,
} from "#api/adapters/db/test-harness.js";
import { loadCmsExport } from "#api/adapters/http/cms-static.js";
import { sendProblem } from "#api/adapters/http/problem.js";
import { createOwner } from "#api/cli/owner-admin.js";
import {
  AUTH_RATE_LIMIT,
  authOrigin,
  publicSiteOrigin,
} from "#api/production.js";
import { seedProject, type SeededState } from "./lifecycle-seed.js";
import {
  adminHandle,
  enrolmentCode,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  printedBackupCodes,
  printedUri,
  ScriptedIo,
} from "./owner-fixture.js";
import { buildTestApp, TEST_PUBLIC_SITE_ORIGIN } from "./test-app.js";
import { codeFromUri } from "./totp.js";

export const SEEDS = ["all", "empty"] as const;
export type Seed = (typeof SEEDS)[number];

export interface E2eServerOptions {
  readonly port: number;
  /** AUTH_ORIGIN: the origin the browser loads the CMS from. */
  readonly origin: string;
  /** The CMS export directory. */
  readonly cms: string;
  readonly seed: Seed;
  /** PUBLIC_SITE_ORIGIN: where Preview's links that leave the item go. */
  readonly publicSiteOrigin: string;
}

/** Parses and checks the command line; throws naming the flag. */
export function parseOptions(args: readonly string[]): E2eServerOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      port: { type: "string" },
      origin: { type: "string" },
      cms: { type: "string" },
      seed: { type: "string" },
      "public-site-origin": { type: "string" },
    },
    strict: true,
  });
  const port = Number(values.port);
  if (!/^[1-9][0-9]{0,4}$/.test(values.port ?? "") || port > 65535) {
    throw new Error("--port must be an integer from 1 to 65535.");
  }
  if (!values.origin) throw new Error("--origin is required.");
  // The production check: https, or http on a loopback host, no path.
  const origin = authOrigin({ AUTH_ORIGIN: values.origin });
  if (!values.cms) throw new Error("--cms is required.");
  if (!(SEEDS as readonly string[]).includes(values.seed ?? "")) {
    throw new Error(`--seed must be one of ${SEEDS.join(", ")}.`);
  }
  let siteOrigin: string;
  try {
    // The production check, as for --origin.
    siteOrigin = publicSiteOrigin({
      PUBLIC_SITE_ORIGIN:
        values["public-site-origin"] ?? TEST_PUBLIC_SITE_ORIGIN,
    });
  } catch {
    throw new Error(
      "--public-site-origin must be an https:// origin (http:// only for a loopback host) with no path.",
    );
  }
  return {
    port,
    origin,
    cms: values.cms,
    seed: values.seed as Seed,
    publicSiteOrigin: siteOrigin,
  };
}

/** The roles may be created by a parallel server at the same moment. */
async function setupRoles(): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await setup();
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

/** The sample Projects of `--seed all`: placeholder titles, never content. */
const SEEDED: readonly { state: SeededState; title: string }[] = [
  { state: "published", title: "Sample published project" },
  {
    state: "published_with_pending_changes",
    title: "Sample project with pending changes",
  },
  { state: "unpublished", title: "Sample unpublished project" },
];

interface Enrolment {
  readonly uri: string;
  readonly backupCodes: string[];
  /** The code the enrolment's verification claimed. */
  readonly claimed: string;
}

async function enrolOwner(db: TestDatabase): Promise<Enrolment> {
  const admin = adminHandle(db.url(ADMIN_ROLE));
  try {
    let claimed = "";
    const io = new ScriptedIo(
      [OWNER_PASSWORD, OWNER_PASSWORD],
      [
        (output) => {
          claimed = enrolmentCode(output);
          return claimed;
        },
      ],
    );
    await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
    return {
      uri: printedUri(io.output),
      backupCodes: printedBackupCodes(io.output),
      claimed,
    };
  } finally {
    await admin.destroy();
  }
}

const SEEDABLE: readonly SeededState[] = [
  "published",
  "published_with_pending_changes",
  "unpublished",
];

/**
 * The seeding probe's request: `{ state, slug, body, governance }`, with a
 * seedable state, a valid slug and Save-tier content; `undefined` otherwise.
 */
function seedRequest(value: unknown) {
  if (typeof value !== "object" || value === null) return undefined;
  const { state, slug, body, governance, ...rest } = value as Record<
    string,
    unknown
  >;
  if (Object.keys(rest).length > 0) return undefined;
  const seedable = SEEDABLE.find((candidate) => candidate === state);
  const parsedSlug = slugSchema.safeParse(slug);
  const content = projectSaveSchema.safeParse({ body, governance });
  if (seedable === undefined || !parsedSlug.success || !content.success) {
    return undefined;
  }
  return { state: seedable, slug: parsedSlug.data, ...content.data };
}

/** The `/__test/e2e/` probes, handing each code out once. */
function probes(enrolment: Enrolment, db: TestDatabase): FastifyPluginAsync {
  const used = new Set<string>([enrolment.claimed]);
  const backupCodes = [...enrolment.backupCodes];
  return async (app) => {
    app.post(
      "/e2e/totp-code",
      { config: { policy: "public" } },
      async (_request, reply) => {
        // Now's code, or the next step's (still accepted, ±1 step) when
        // now's was handed out or claimed by the enrolment.
        for (const offset of [0, 1]) {
          const code = codeFromUri(enrolment.uri, offset);
          if (!used.has(code)) {
            used.add(code);
            return reply.header("cache-control", "no-store").send({ code });
          }
        }
        return sendProblem(reply, "conflict");
      },
    );
    app.post(
      "/e2e/backup-code",
      { config: { policy: "public" } },
      async (_request, reply) => {
        const code = backupCodes.shift();
        if (code === undefined) return sendProblem(reply, "conflict");
        return reply.header("cache-control", "no-store").send({ code });
      },
    );
    app.post(
      "/e2e/seed-project",
      { config: { policy: "public" } },
      async (request, reply) => {
        const parsed = seedRequest(request.body);
        if (parsed === undefined)
          return sendProblem(reply, "validation_failed");
        const { state, ...options } = parsed;
        const seeded = await seedProject(db.as(MIGRATOR_ROLE), state, options);
        return reply
          .code(201)
          .header("cache-control", "no-store")
          .send({ id: seeded.id });
      },
    );
  };
}

/** Only error lines reach stderr; request lines stay out of the test log. */
const errorsOnly = {
  write(line: string): void {
    if (/"level":(50|60)\b/.test(line)) process.stderr.write(line);
  },
};

export async function startE2eServer(
  options: E2eServerOptions,
): Promise<{ close(): Promise<void> }> {
  const cms = await loadCmsExport(options.cms);
  await setupRoles();
  const db = await createTestDatabase();
  let database: Database | undefined;
  let closeApp: (() => Promise<void>) | undefined;
  const close = async () => {
    await closeApp?.().catch(() => undefined);
    await database?.destroy().catch(() => undefined);
    await db.drop();
  };
  try {
    await migrate({
      connection: db.as(MIGRATOR_ROLE),
      migrationsDir: MIGRATIONS_DIR,
      lockTimeout: "5s",
      statementTimeout: "60s",
    });
    const enrolment = await enrolOwner(db);
    database = createDatabase(db.url(API_ROLE));
    const app = await buildTestApp({
      database,
      lookups: { count: 0 },
      logStream: errorsOnly,
      rateLimit: AUTH_RATE_LIMIT,
      trustProxyHops: 1,
      origin: options.origin,
      publicSiteOrigin: options.publicSiteOrigin,
      cms,
      extraProbes: probes(enrolment, db),
    });
    closeApp = () => app.close();
    if (options.seed === "all") {
      const draft = await app.inject({
        method: "POST",
        url: "/__test/api/projects",
        headers: { "content-type": "application/json" },
        payload: JSON.stringify({ body: {}, governance: {} }),
      });
      if (draft.statusCode !== 201) {
        throw new Error(`seeding the Draft failed: ${draft.statusCode}`);
      }
      for (const { state, title } of SEEDED) {
        await seedProject(db.as(MIGRATOR_ROLE), state, {
          body: { title: { en: title } },
        });
      }
    }
    await app.listen({ port: options.port, host: "localhost" });
    return { close };
  } catch (error) {
    await close().catch(() => undefined);
    throw error;
  }
}

async function main(): Promise<void> {
  let server: { close(): Promise<void> };
  try {
    server = await startE2eServer(parseOptions(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write(
      `e2e server failed to start: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  }
  let closing = false;
  const stop = () => {
    if (closing) return;
    closing = true;
    server.close().then(
      () => process.exit(0),
      (error: unknown) => {
        process.stderr.write(
          `e2e server failed to stop: ${error instanceof Error ? error.message : String(error)}\n`,
        );
        process.exit(1);
      },
    );
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

// Only as the entry point: importing the module starts nothing.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  await main();
}
