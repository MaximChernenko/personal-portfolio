import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checksumOf,
  describeFailure,
  describeTarget,
  isTransactional,
  MigrationError,
  pendingMigrations,
  readMigrationFiles,
  validateFileNames,
  type MigrationFile,
} from "./migrator.js";

function file(name: string, sql = `-- ${name}`): MigrationFile {
  return {
    name,
    sql,
    checksum: checksumOf(Buffer.from(sql)),
    transactional: isTransactional(sql),
  };
}

function caught(fn: () => unknown): MigrationError {
  try {
    fn();
  } catch (error) {
    if (error instanceof MigrationError) return error;
    throw error;
  }
  throw new Error("expected a MigrationError");
}

describe("validateFileNames", () => {
  it("returns NNNN_snake_name.sql files in name order and skips dotfiles", () => {
    expect(
      validateFileNames([
        "0010_later.sql",
        ".DS_Store",
        "0002_add_index.sql",
        "0001_baseline.sql",
      ]),
    ).toEqual(["0001_baseline.sql", "0002_add_index.sql", "0010_later.sql"]);
  });

  it.each([
    "1_x.sql",
    "0002-x.sql",
    "0002_X.sql",
    "0002_x.SQL",
    "0002_.sql",
    "0002_x__y.sql",
    "00002_x.sql",
    "0002_x.sql.bak",
    "README.md",
  ])("rejects %s, naming the file", (name) => {
    const error = caught(() => validateFileNames(["0001_baseline.sql", name]));
    expect(error.kind).toBe("invalid-name");
    expect(error.file).toBe(name);
    expect(error.message).toContain(name);
  });

  it("rejects a repeated number", () => {
    const error = caught(() =>
      validateFileNames(["0002_b.sql", "0001_baseline.sql", "0002_a.sql"]),
    );
    expect(error.kind).toBe("duplicate-number");
    expect(error.message).toContain("0002_b.sql");
    expect(error.message).toContain("0002_a.sql");
  });
});

describe("isTransactional", () => {
  it("is false only when the first line is exactly the marker", () => {
    expect(isTransactional("-- migrate:no-transaction\nCREATE INDEX x;")).toBe(
      false,
    );
    expect(isTransactional("-- migrate:no-transaction\r\nSELECT 1;")).toBe(
      false,
    );
    expect(isTransactional("-- migrate:no-transaction  \nSELECT 1;")).toBe(
      false,
    );
  });

  it.each([
    "SELECT 1;",
    "\n-- migrate:no-transaction\nSELECT 1;",
    "--migrate:no-transaction\nSELECT 1;",
    " -- migrate:no-transaction\nSELECT 1;",
    "-- migrate:no-transactions\nSELECT 1;",
    "SELECT 1;\n-- migrate:no-transaction",
  ])("treats %j as transactional", (sql) => {
    expect(isTransactional(sql)).toBe(true);
  });
});

describe("checksumOf", () => {
  it("is the lowercase hex SHA-256 of the bytes", () => {
    expect(checksumOf(Buffer.from("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("changes with any byte, including line endings", () => {
    expect(checksumOf(Buffer.from("SELECT 1;\n"))).not.toBe(
      checksumOf(Buffer.from("SELECT 1;\r\n")),
    );
  });
});

describe("pendingMigrations", () => {
  const files = [file("0001_a.sql"), file("0002_b.sql"), file("0003_c.sql")];
  const applied = (...names: string[]) =>
    names.map((name) => ({
      name,
      checksum: files.find((f) => f.name === name)!.checksum,
    }));

  it("returns every file when nothing is applied", () => {
    expect(pendingMigrations(files, []).map((f) => f.name)).toEqual([
      "0001_a.sql",
      "0002_b.sql",
      "0003_c.sql",
    ]);
  });

  it("returns only files after the applied ones, and nothing when up to date", () => {
    expect(
      pendingMigrations(files, applied("0001_a.sql")).map((f) => f.name),
    ).toEqual(["0002_b.sql", "0003_c.sql"]);
    expect(
      pendingMigrations(
        files,
        applied("0001_a.sql", "0002_b.sql", "0003_c.sql"),
      ),
    ).toEqual([]);
  });

  it("rejects an applied file whose checksum differs", () => {
    const error = caught(() =>
      pendingMigrations(files, [
        ...applied("0001_a.sql"),
        { name: "0002_b.sql", checksum: "0".repeat(64) },
      ]),
    );
    expect(error.kind).toBe("edited");
    expect(error.file).toBe("0002_b.sql");
  });

  it("rejects an applied file that is gone", () => {
    const error = caught(() =>
      pendingMigrations(files, [
        ...applied("0001_a.sql"),
        { name: "0004_gone.sql", checksum: "0".repeat(64) },
      ]),
    );
    expect(error.kind).toBe("missing");
    expect(error.file).toBe("0004_gone.sql");
  });

  it("rejects a pending file that sorts before the latest applied one", () => {
    const error = caught(() =>
      pendingMigrations(files, applied("0001_a.sql", "0003_c.sql")),
    );
    expect(error.kind).toBe("out-of-order");
    expect(error.file).toBe("0002_b.sql");
    expect(error.message).toContain("0003_c.sql");
  });
});

describe("readMigrationFiles", () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it("reads files in order with checksum and marker", async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "pf-migrator-unit-"));
    await writeFile(
      path.join(dir, "0002_index.sql"),
      "-- migrate:no-transaction\nSELECT 2;\n",
    );
    await writeFile(path.join(dir, "0001_baseline.sql"), "SELECT 1;\n");
    const files = await readMigrationFiles(dir);
    expect(files.map((f) => [f.name, f.transactional])).toEqual([
      ["0001_baseline.sql", true],
      ["0002_index.sql", false],
    ]);
    expect(files[0].checksum).toBe(checksumOf(Buffer.from("SELECT 1;\n")));
  });

  it("rejects a directory with a migration name", async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "pf-migrator-unit-"));
    await mkdir(path.join(dir, "0001_baseline.sql"));
    await expect(readMigrationFiles(dir)).rejects.toMatchObject({
      kind: "invalid-name",
      file: "0001_baseline.sql",
    });
  });
});

describe("describeTarget", () => {
  it("shows only user@host/db", () => {
    const target = describeTarget(
      `postgres://portfolio_migrator:${"redaction-probe"}@db.internal:6543/portfolio?sslmode=require`,
    );
    expect(target).toBe("portfolio_migrator@db.internal/portfolio");
    expect(target).not.toContain("redaction-probe");
    expect(target).not.toContain("sslmode");
  });

  it("shows the user and host pg connects with when query parameters override them", () => {
    const target = describeTarget(
      `postgres://portfolio_migrator:${"redaction-probe"}@db.internal/portfolio?host=other.internal&user=other_user`,
    );
    expect(target).toBe("other_user@other.internal/portfolio");
    expect(target).not.toContain("redaction-probe");
  });

  it("throws for a string that is not a URL, without echoing it", () => {
    expect(() => describeTarget("not a url")).toThrow(/^not a URL$/);
  });
});

describe("describeFailure", () => {
  it("uses the MigrationError message as is", () => {
    expect(
      describeFailure(
        new MigrationError("locked", "migration already running"),
      ),
    ).toBe("migration already running");
  });

  it("names the code of an error without a message", () => {
    const error = Object.assign(new AggregateError([], ""), {
      code: "ECONNREFUSED",
    });
    expect(describeFailure(error)).toBe("migration run failed: ECONNREFUSED");
  });
});
