// Disposable SP-A3 harness: database access, schema and consumption-boundary
// instrumentation. Not product code.
import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";
import {
  Kysely,
  PostgresDialect,
  sql,
  type KyselyPlugin,
  type OperationNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryId,
  type QueryResult,
  type RootOperationNode,
  type UnknownRow,
} from "kysely";
import pg from "pg";
import type { BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";

// ---------------------------------------------------------------------------
// Per-request store (AsyncLocalStorage). The pair id is bound only when the
// runner-only switch BARRIERS=on is set (see app.ts), so outside the paired
// runs nothing below changes behaviour.

export interface Observation {
  readonly pair: string;
  readonly role: string;
  readonly event: string;
  readonly t: number;
  readonly detail: string | null;
}

export interface RequestStore {
  readonly pair: string | undefined;
  readonly role: string | undefined;
  readonly path: string;
  readonly events: Observation[];
  twoFactorReadBarrierDone: boolean;
}

export const requestStore = new AsyncLocalStorage<RequestStore>();

/** Wall-clock milliseconds with sub-millisecond resolution (one process). */
export function now(): number {
  return performance.timeOrigin + performance.now();
}

export function observe(event: string, detail: string | null = null): void {
  const store = requestStore.getStore();
  if (store?.pair === undefined || store.role === undefined) return;
  store.events.push({
    pair: store.pair,
    role: store.role,
    event,
    t: now(),
    detail,
  });
}

// ---------------------------------------------------------------------------
// Pair barrier: both requests of a pair wait at the same point; the second
// arrival releases both. A barrier that does not fill within the timeout
// releases its waiter with `false` (counted as "no overlap").

interface Barrier {
  arrived: number;
  resolve: (filled: boolean) => void;
  readonly promise: Promise<boolean>;
  timer: NodeJS.Timeout | undefined;
}

const barriers = new Map<string, Barrier>();

export function pairBarrier(key: string, timeoutMs = 2000): Promise<boolean> {
  let barrier = barriers.get(key);
  if (barrier === undefined) {
    let resolve!: (filled: boolean) => void;
    const promise = new Promise<boolean>((r) => {
      resolve = r;
    });
    const created: Barrier = { arrived: 0, resolve, promise, timer: undefined };
    created.timer = setTimeout(() => {
      barriers.delete(key);
      created.resolve(false);
    }, timeoutMs);
    barriers.set(key, created);
    barrier = created;
  }
  barrier.arrived += 1;
  if (barrier.arrived >= 2) {
    clearTimeout(barrier.timer);
    barriers.delete(key);
    barrier.resolve(true);
  }
  return barrier.promise;
}

// ---------------------------------------------------------------------------
// Kysely plugin: records when `twoFactor` reads return and when `twoFactor`
// writes start and end, per request, and (BARRIERS=on, verify-backup-code
// only) holds each request at a pair barrier right after its first
// `twoFactor` read returns, so both reads finish before either write.

const TWO_FACTOR_TABLE = "twoFactor";
const BACKUP_CODE_VERIFY_PATH = "/two-factor/verify-backup-code";

interface QueryInfo {
  readonly kind: "select" | "update";
  readonly touchesBackupCodes: boolean;
}

function tableNameOf(node: OperationNode | undefined): string | undefined {
  if (node === undefined) return undefined;
  const anyNode = node as unknown as {
    kind: string;
    node?: OperationNode;
    table?: { identifier?: { name?: string } };
    from?: { froms: OperationNode[] };
  };
  if (anyNode.kind === "AliasNode") return tableNameOf(anyNode.node);
  if (anyNode.kind === "TableNode") return anyNode.table?.identifier?.name;
  // The Kysely adapter's findOne selects from a subquery aliased "primary".
  if (anyNode.kind === "SelectQueryNode") return tableNameOf(anyNode.from?.froms[0]);
  return undefined;
}

function describe(node: RootOperationNode): QueryInfo | undefined {
  if (node.kind === "SelectQueryNode") {
    const table = tableNameOf(node.from?.froms[0]);
    return table === TWO_FACTOR_TABLE
      ? { kind: "select", touchesBackupCodes: false }
      : undefined;
  }
  if (node.kind === "UpdateQueryNode") {
    const table = tableNameOf(node.table);
    if (table !== TWO_FACTOR_TABLE) return undefined;
    const touches = (node.updates ?? []).some((update) => {
      const column = update.column as unknown as {
        column?: { name?: string };
      };
      return column.column?.name === "backupCodes";
    });
    return { kind: "update", touchesBackupCodes: touches };
  }
  return undefined;
}

export class ConsumptionBoundaryPlugin implements KyselyPlugin {
  readonly #queries = new WeakMap<QueryId, QueryInfo>();
  readonly #barriers: boolean;

  constructor(barriers: boolean) {
    this.#barriers = barriers;
  }

  transformQuery({ node, queryId }: PluginTransformQueryArgs): RootOperationNode {
    const store = requestStore.getStore();
    if (store?.pair === undefined) return node;
    const info = describe(node);
    if (info !== undefined) {
      this.#queries.set(queryId, info);
      if (info.kind === "update") {
        observe(info.touchesBackupCodes ? "tf_cas_start" : "tf_write_start");
      }
    }
    return node;
  }

  async transformResult({
    result,
    queryId,
  }: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    const info = this.#queries.get(queryId);
    if (info === undefined) return result;
    const store = requestStore.getStore();
    if (info.kind === "select") {
      observe("tf_read_end");
      if (
        this.#barriers &&
        store !== undefined &&
        store.path === BACKUP_CODE_VERIFY_PATH &&
        !store.twoFactorReadBarrierDone
      ) {
        store.twoFactorReadBarrierDone = true;
        const filled = await pairBarrier(`${store.pair}:tf-read`);
        observe(filled ? "tf_barrier_released" : "tf_barrier_timeout");
      }
    } else {
      const rows = Number(result.numAffectedRows ?? BigInt(result.rows.length));
      observe(info.touchesBackupCodes ? "tf_cas_end" : "tf_write_end", `rows=${rows}`);
    }
    return result;
  }
}

// ---------------------------------------------------------------------------

export interface Database {
  readonly pool: pg.Pool;
  readonly db: Kysely<any>;
}

export function openDatabase(connectionString: string, barriers: boolean): Database {
  const pool = new pg.Pool({ connectionString, max: 20 });
  const db = new Kysely<any>({
    dialect: new PostgresDialect({ pool }),
    plugins: [new ConsumptionBoundaryPlugin(barriers)],
  });
  return { pool, db };
}

/** Drops and recreates the disposable database (admin connection). */
export async function recreateDatabase(adminUrl: string, name: string): Promise<void> {
  if (!/^pf_sp_a3[a-z0-9_]*$/.test(name)) {
    throw new Error("refusing to recreate a database outside pf_sp_a3*");
  }
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${name}`);
  } finally {
    await admin.end();
  }
}

export interface SchemaReport {
  readonly frameworkTablesCreated: readonly string[];
  readonly frameworkColumnsAdded: readonly string[];
  readonly sessionIdType: string;
}

/**
 * Framework schema through better-auth's own `getMigrations` (1.7.29), then
 * the harness's own tables. `session_security_context` is ours, never an
 * additionalField, with an FK to `session` ON DELETE CASCADE.
 */
export async function migrate(
  db: Kysely<any>,
  options: BetterAuthOptions,
): Promise<SchemaReport> {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(options);
  await runMigrations();
  const idType = await sql<{ data_type: string }>`
    SELECT data_type FROM information_schema.columns
    WHERE table_name = 'session' AND column_name = 'id'`.execute(db);

  await sql`
    CREATE TABLE session_security_context (
      session_id text PRIMARY KEY REFERENCES "session"(id) ON DELETE CASCADE,
      context text NOT NULL CHECK (context IN ('enrolment', 'recovery', 'owner')),
      mfa_method text CHECK (mfa_method IN ('totp', 'backup_code')),
      mfa_verified_at timestamptz,
      last_activity_at timestamptz NOT NULL DEFAULT now(),
      created_at timestamptz NOT NULL DEFAULT now()
    )`.execute(db);

  // R2 claim-before-verify guard. The raw code is stored here only because
  // the database is disposable; the storage form is a 7.11 property.
  await sql`
    CREATE TABLE totp_claim (
      user_id text NOT NULL,
      two_factor_id text NOT NULL,
      scope text NOT NULL CHECK (scope IN ('sign-in', 'enrolment')),
      code text NOT NULL,
      claimed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, two_factor_id, scope, code)
    )`.execute(db);

  // Minimal enrolment-token stand-in (single use, 15 min); its real
  // properties (keyed hash, CLI issuance) belong to 7.1 and 7.11.
  await sql`
    CREATE TABLE enrolment_token (
      token_sha256 text PRIMARY KEY,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      expires_at timestamptz NOT NULL,
      consumed_at timestamptz
    )`.execute(db);

  await sql`
    CREATE TABLE harness_observation (
      id bigserial PRIMARY KEY,
      pair text NOT NULL,
      role text NOT NULL,
      event text NOT NULL,
      t double precision NOT NULL,
      detail text
    )`.execute(db);

  return {
    frameworkTablesCreated: toBeCreated.map((t) => t.table),
    frameworkColumnsAdded: toBeAdded.flatMap((t) =>
      Object.keys(t.fields).map((f) => `${t.table}.${f}`),
    ),
    sessionIdType: idType.rows[0]?.data_type ?? "unknown",
  };
}

export async function flushObservations(
  db: Kysely<any>,
  events: readonly Observation[],
): Promise<void> {
  if (events.length === 0) return;
  await db
    .insertInto("harness_observation")
    .values(events.map((e) => ({ ...e })))
    .execute();
}

/**
 * A fingerprint of the framework tables, to detect any state change caused
 * by a request (A3-4: "changes database state").
 */
export async function frameworkFingerprint(db: Kysely<any>): Promise<string> {
  const result = await sql<{ fp: string }>`
    SELECT md5(
      coalesce((SELECT string_agg(s.id || s."updatedAt"::text || s."expiresAt"::text, ',' ORDER BY s.id) FROM "session" s), '') || '|' ||
      coalesce((SELECT string_agg(u.id || u.name || u.email || u."updatedAt"::text || coalesce(u."twoFactorEnabled"::text, ''), ',' ORDER BY u.id) FROM "user" u), '') || '|' ||
      coalesce((SELECT string_agg(a.id || coalesce(a.password, '') || a."updatedAt"::text, ',' ORDER BY a.id) FROM "account" a), '') || '|' ||
      coalesce((SELECT string_agg(t.id || t.secret || t."backupCodes" || coalesce(t.verified::text, ''), ',' ORDER BY t.id) FROM "twoFactor" t), '') || '|' ||
      coalesce((SELECT string_agg(c.session_id || c.context, ',' ORDER BY c.session_id) FROM session_security_context c), '')
    ) AS fp`.execute(db);
  return result.rows[0]!.fp;
}
