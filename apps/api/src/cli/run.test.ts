// The admin CLI's argument parsing and configuration (story 7.1).
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  adminDatabaseUrl,
  CLI_EVENTS,
  cliEventLine,
  parseCommand,
  terminalIo,
  terminalRefusal,
} from "./run.js";

describe("parseCommand", () => {
  it.each([
    [
      ["owner", "create", "--email", "o@example.org"],
      { kind: "owner-create", email: "o@example.org", name: "Owner" },
    ],
    [
      ["owner", "create", "--name", "Max", "--email", "o@example.org"],
      { kind: "owner-create", email: "o@example.org", name: "Max" },
    ],
    [["password", "set"], { kind: "password-set" }],
    [["totp", "enrol"], { kind: "totp-enrol" }],
    [["backup-codes", "rotate"], { kind: "backup-codes-rotate" }],
    [["sessions", "revoke"], { kind: "sessions-revoke" }],
    [
      ["post-restore", "--deployed-version", "0"],
      { kind: "post-restore", deployedVersion: 0 },
    ],
    [
      ["post-restore", "--deployed-version", "50"],
      { kind: "post-restore", deployedVersion: 50 },
    ],
  ])("%j", (args, command) => {
    expect(parseCommand(args)).toEqual(command);
  });

  it.each([
    [[]],
    [["owner"]],
    [["owner", "create"]],
    [["owner", "create", "--email"]],
    [["owner", "create", "--email", "o@example.org", "--password", "x"]],
    [["password", "set", "hunter2"]],
    [["totp", "enroll"]],
    [["two-factor", "disable"]],
    [["post-restore"]],
    [["post-restore", "--deployed-version"]],
    [["post-restore", "50"]],
    [["post-restore", "--deployed-version", ""]],
    [["post-restore", "--deployed-version", "-1"]],
    [["post-restore", "--deployed-version", "050"]],
    [["post-restore", "--deployed-version", "1.5"]],
    [["post-restore", "--deployed-version", "1e3"]],
    [["post-restore", "--deployed-version", "9007199254740993"]],
    [["post-restore", "--deployed-version", "50", "--force"]],
  ])("refuses %j", (args) => {
    expect(parseCommand(args)).toBeUndefined();
  });
});

describe("adminDatabaseUrl", () => {
  it("requires a postgres URL and never echoes it", () => {
    expect(() => adminDatabaseUrl({})).toThrow(
      "ADMIN_DATABASE_URL is not set.",
    );
    expect(() =>
      adminDatabaseUrl({ ADMIN_DATABASE_URL: "mysql://u:secret@h/d" }),
    ).toThrow(
      /^ADMIN_DATABASE_URL must be a postgres:\/\/ or postgresql:\/\/ URL\.$/,
    );
    expect(adminDatabaseUrl({ ADMIN_DATABASE_URL: "postgresql://u@h/d" })).toBe(
      "postgresql://u@h/d",
    );
  });
});

describe("terminalRefusal", () => {
  it("refuses unless stdin and stdout are both terminals", () => {
    expect(terminalRefusal(true, true)).toBeUndefined();
    for (const [input, output] of [
      [true, false],
      [false, true],
      [undefined, true],
      [true, undefined],
    ] as const) {
      expect(terminalRefusal(input, output)).toMatch(/interactive terminal/);
    }
  });
});

describe("terminalIo", () => {
  it.each(["SIGINT", "SIGTERM", "SIGHUP"])(
    "%s aborts the pending prompt and every later one",
    async (signal) => {
      const signals = new EventEmitter();
      const io = terminalIo({
        stdin: Object.assign(new PassThrough(), { isTTY: true }),
        stdout: new PassThrough(),
        once: (name, listener) => signals.once(name, listener),
        removeListener: (name, listener) =>
          signals.removeListener(name, listener),
      });
      const pending = io.line("Code: ");
      expect(io.interrupted).toBe(false);
      signals.emit(signal);
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      await expect(io.secret("Password: ")).rejects.toMatchObject({
        name: "AbortError",
      });
      expect(io.interrupted).toBe(true);
      io.close();
      expect(signals.listenerCount("SIGINT")).toBe(0);
    },
  );

  it("Ctrl-C typed at a prompt (raw mode) aborts it", async () => {
    const stdin = Object.assign(new PassThrough(), { isTTY: true });
    const signals = new EventEmitter();
    const io = terminalIo({
      stdin,
      stdout: new PassThrough(),
      once: (name, listener) => signals.once(name, listener),
      removeListener: (name, listener) =>
        signals.removeListener(name, listener),
    });
    const pending = io.line("Code: ");
    stdin.write("\u0003");
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(io.interrupted).toBe(true);
    io.close();
  });
});

describe("cliEventLine (story 7.4)", () => {
  const at = new Date("2026-12-13T12:00:00.000Z");

  it("names every command's event", () => {
    expect(CLI_EVENTS).toEqual({
      "owner-create": "cli.owner_create",
      "password-set": "cli.password_set",
      "totp-enrol": "cli.totp_enrol",
      "backup-codes-rotate": "cli.backup_codes_rotate",
      "sessions-revoke": "cli.sessions_revoke",
      "post-restore": "cli.post_restore",
    });
  });

  it("is one JSON line with time, event and outcome, and never a value", () => {
    const line = cliEventLine(
      { kind: "owner-create", email: "o@example.org", name: "Max" },
      "success",
      at,
    );
    expect(line).not.toContain("\n");
    expect(JSON.parse(line)).toEqual({
      time: "2026-12-13T12:00:00.000Z",
      event: "cli.owner_create",
      outcome: "success",
    });
    expect(line).not.toContain("o@example.org");
    expect(line).not.toContain("Max");
    for (const outcome of ["failure", "interrupted"] as const) {
      expect(
        JSON.parse(cliEventLine({ kind: "totp-enrol" }, outcome, at)),
      ).toEqual({
        time: "2026-12-13T12:00:00.000Z",
        event: "cli.totp_enrol",
        outcome,
      });
    }
  });
});
