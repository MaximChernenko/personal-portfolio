// The admin CLI's argument parsing, configuration and terminal (story 7.1);
// the entry point is admin.ts, the commands owner-admin.ts. Story 7.4 (Owner
// Decision 2): each command ends with one structured JSON line on the local
// stderr, `{"time","event":"cli.<command>","outcome"}`, carrying no value
// (no email, password, code, URI or URL). Nothing is sent anywhere else.
import process, { stdin, stdout, stderr } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import type { Kysely } from "kysely";
import { createAuth } from "#api/adapters/auth/auth.js";
import { createDatabase } from "#api/adapters/db/client.js";
import {
  AUTH_RATE_LIMIT,
  authOrigin,
  authSecret,
  ConfigurationError,
} from "#api/production.js";
import {
  AdminError,
  createOwner,
  enrolTotp,
  postRestore,
  revokeSessions,
  rotateBackupCodes,
  setPassword,
  type AdminDeps,
  type AdminIo,
} from "./owner-admin.js";

export const ADMIN_DATABASE_URL_VARIABLE = "ADMIN_DATABASE_URL";

export const USAGE = `Usage: admin <command>

  owner create --email <address> [--name <name>]
  password set
  totp enrol
  backup-codes rotate
  sessions revoke
  post-restore --deployed-version <N>

Environment: ADMIN_DATABASE_URL, BETTER_AUTH_SECRET, AUTH_ORIGIN.`;

export type Command =
  | {
      readonly kind: "owner-create";
      readonly email: string;
      readonly name: string;
    }
  | { readonly kind: "password-set" }
  | { readonly kind: "totp-enrol" }
  | { readonly kind: "backup-codes-rotate" }
  | { readonly kind: "sessions-revoke" }
  | { readonly kind: "post-restore"; readonly deployedVersion: number };

/** A content version as the site serves it: a plain, safe, non-negative integer. */
function contentVersion(value: string): number | undefined {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) return undefined;
  const version = Number(value);
  return Number.isSafeInteger(version) ? version : undefined;
}

/** The command an argument list names, or `undefined` for anything else. */
export function parseCommand(args: readonly string[]): Command | undefined {
  if (args[0] === "post-restore") {
    const deployedVersion =
      args.length === 3 && args[1] === "--deployed-version"
        ? contentVersion(args[2])
        : undefined;
    return deployedVersion === undefined
      ? undefined
      : { kind: "post-restore", deployedVersion };
  }
  const [noun, verb, ...rest] = args;
  const words = `${noun ?? ""} ${verb ?? ""}`;
  if (words === "owner create") {
    let email: string | undefined;
    let name = "Owner";
    for (let index = 0; index < rest.length; index += 2) {
      const value = rest[index + 1];
      if (value === undefined) return undefined;
      if (rest[index] === "--email") email = value;
      else if (rest[index] === "--name") name = value;
      else return undefined;
    }
    return email === undefined
      ? undefined
      : { kind: "owner-create", email, name };
  }
  if (rest.length > 0) return undefined;
  switch (words) {
    case "password set":
      return { kind: "password-set" };
    case "totp enrol":
      return { kind: "totp-enrol" };
    case "backup-codes rotate":
      return { kind: "backup-codes-rotate" };
    case "sessions revoke":
      return { kind: "sessions-revoke" };
    default:
      return undefined;
  }
}

/** The event name of each command (story 7.4). */
export const CLI_EVENTS: Record<Command["kind"], string> = {
  "owner-create": "cli.owner_create",
  "password-set": "cli.password_set",
  "totp-enrol": "cli.totp_enrol",
  "backup-codes-rotate": "cli.backup_codes_rotate",
  "sessions-revoke": "cli.sessions_revoke",
  "post-restore": "cli.post_restore",
};

export type CliOutcome = "success" | "failure" | "interrupted";

/** The one JSON line a command's end writes to stderr; no value of the command. */
export function cliEventLine(
  command: Command,
  outcome: CliOutcome,
  now: Date = new Date(),
): string {
  return JSON.stringify({
    time: now.toISOString(),
    event: CLI_EVENTS[command.kind],
    outcome,
  });
}

/** ADMIN_DATABASE_URL: a postgres:// or postgresql:// URL. */
export function adminDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const value = env[ADMIN_DATABASE_URL_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${ADMIN_DATABASE_URL_VARIABLE} is not set.`);
  }
  if (!/^postgres(ql)?:\/\//i.test(value)) {
    throw new ConfigurationError(
      `${ADMIN_DATABASE_URL_VARIABLE} must be a postgres:// or postgresql:// URL.`,
    );
  }
  return value;
}

export async function runCommand(
  command: Command,
  deps: AdminDeps,
): Promise<void> {
  switch (command.kind) {
    case "owner-create":
      return createOwner(deps, command);
    case "password-set":
      return setPassword(deps);
    case "totp-enrol":
      return enrolTotp(deps);
    case "backup-codes-rotate":
      return rotateBackupCodes(deps);
    case "sessions-revoke":
      return revokeSessions(deps);
    case "post-restore":
      return postRestore(deps, command);
  }
}

/** The signals that interrupt the CLI. */
export const INTERRUPT_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** What the terminal needs of the process: its streams and its signals. */
export interface TerminalProcess {
  readonly stdin: NodeJS.ReadableStream & { isTTY?: boolean };
  readonly stdout: NodeJS.WritableStream;
  once(
    signal: (typeof INTERRUPT_SIGNALS)[number],
    listener: () => void,
  ): unknown;
  removeListener(signal: string, listener: () => void): unknown;
}

export interface TerminalIo extends AdminIo {
  /** Whether an interrupt aborted the prompts. */
  readonly interrupted: boolean;
  close(): void;
}

/**
 * The terminal, with hidden input for secrets. Ctrl-C (which readline
 * swallows in raw mode), SIGINT, SIGTERM and SIGHUP abort the pending prompt
 * and every later one, so the command's own cleanup runs (`createOwner`
 * deletes a partly created Owner; the final revocation runs) instead of the
 * process waiting or dying mid-command.
 */
export function terminalIo(process: TerminalProcess): TerminalIo {
  const { stdin, stdout } = process;
  const controller = new AbortController();
  const abort = () => controller.abort();
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) stdout.write(chunk, encoding);
      callback();
    },
  });
  const rl = createInterface({
    input: stdin,
    output,
    terminal: stdin.isTTY === true,
  });
  rl.on("SIGINT", abort);
  for (const signal of INTERRUPT_SIGNALS) process.once(signal, abort);
  const ask = (prompt: string) =>
    rl.question(prompt, { signal: controller.signal });
  return {
    async secret(prompt) {
      if (stdin.isTTY !== true) {
        throw new AdminError(
          "Secrets are read only from an interactive terminal.",
        );
      }
      stdout.write(prompt);
      muted = true;
      try {
        return await ask("");
      } finally {
        muted = false;
        stdout.write("\n");
      }
    },
    line: (prompt) => ask(prompt),
    print: (text) => {
      stdout.write(`${text}\n`);
    },
    get interrupted() {
      return controller.signal.aborted;
    },
    close: () => {
      for (const signal of INTERRUPT_SIGNALS) {
        process.removeListener(signal, abort);
      }
      rl.close();
    },
  };
}

/**
 * The refusal when stdin and stdout are not both terminals: the CLI prints
 * the otpauth URI and backup codes, which must never land in a pipe or file.
 */
export function terminalRefusal(
  stdinTTY: boolean | undefined,
  stdoutTTY: boolean | undefined,
): string | undefined {
  return stdinTTY === true && stdoutTTY === true
    ? undefined
    : "The admin CLI runs only in an interactive terminal: stdin and stdout must both be a terminal, never a pipe or a file.";
}

export async function main(
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<number> {
  const command = parseCommand(args);
  if (command === undefined) {
    stderr.write(`${USAGE}\n`);
    return 1;
  }
  const event = (outcome: CliOutcome): void => {
    stderr.write(`${cliEventLine(command, outcome)}\n`);
  };
  const refusal = terminalRefusal(stdin.isTTY, stdout.isTTY);
  if (refusal !== undefined) {
    stderr.write(`${refusal}\n`);
    event("failure");
    return 1;
  }
  let url: string;
  let secret: string;
  let origin: string;
  try {
    url = adminDatabaseUrl(env);
    secret = authSecret(env);
    origin = authOrigin(env);
  } catch (error) {
    stderr.write(
      `${error instanceof ConfigurationError ? error.message : "Configuration failed."}\n`,
    );
    event("failure");
    return 1;
  }
  const database = createDatabase(url);
  const io = terminalIo(process);
  try {
    const db = database.db as Kysely<unknown>;
    await runCommand(command, {
      auth: createAuth({ db, secret, origin, rateLimit: AUTH_RATE_LIMIT }),
      db,
      io,
    });
    event("success");
    return 0;
  } catch (error) {
    const message = io.interrupted
      ? "Interrupted."
      : error instanceof AdminError
        ? error.message
        : "The command failed.";
    stderr.write(`${message}\n`);
    event(io.interrupted ? "interrupted" : "failure");
    return 1;
  } finally {
    io.close();
    await database.destroy();
  }
}
