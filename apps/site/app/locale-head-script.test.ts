// Story 6.6 I/O matrix, script level: the locale head script evaluated in
// `node:vm` with a fake `location` and `localStorage`. The browser behaviour
// (redirect before <body>, paint entries, history, no JS, CSP) is in
// e2e/site/locale-routing.spec.ts.
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { LOCALE_HEAD_SCRIPT, LOCALE_STORAGE_KEY } from "./locale-head-script";

interface Run {
  /** The URL the document was replaced with, if any. */
  replacedWith: string | null;
  /** Every `localStorage` method call, as `method(args)`. */
  storageCalls: string[];
}

function run(
  url: string,
  storage: Record<string, string> | "getter-throws" | "getitem-throws",
): Run {
  const { pathname, search, hash } = new URL(url, "https://example.test");
  const storageCalls: string[] = [];
  const replace = vi.fn();
  const store = {
    getItem(key: string) {
      storageCalls.push(`getItem(${key})`);
      if (storage === "getitem-throws") {
        throw new Error("SecurityError");
      }
      return typeof storage === "object" ? (storage[key] ?? null) : null;
    },
    setItem(key: string) {
      storageCalls.push(`setItem(${key})`);
    },
    removeItem(key: string) {
      storageCalls.push(`removeItem(${key})`);
    },
    clear() {
      storageCalls.push("clear()");
    },
  };
  const context: Record<string, unknown> = {
    location: { pathname, search, hash, replace },
  };
  context.window = context;
  Object.defineProperty(context, "localStorage", {
    get() {
      if (storage === "getter-throws") {
        throw new Error("SecurityError: The operation is insecure.");
      }
      return store;
    },
  });
  vm.runInNewContext(LOCALE_HEAD_SCRIPT, context);
  expect(replace.mock.calls.length).toBeLessThanOrEqual(1);
  return {
    replacedWith: (replace.mock.calls[0]?.[0] as string | undefined) ?? null,
    storageCalls,
  };
}

describe("LOCALE_HEAD_SCRIPT", () => {
  it("is one constant expression reading only the `locale` key", () => {
    expect(LOCALE_STORAGE_KEY).toBe("locale");
    expect(LOCALE_HEAD_SCRIPT).toContain(`getItem('${LOCALE_STORAGE_KEY}')`);
    // Nothing a template or a build could interpolate, and no writes.
    expect(LOCALE_HEAD_SCRIPT).not.toMatch(/\$\{|setItem|removeItem|clear\(/);
    expect(LOCALE_HEAD_SCRIPT).not.toMatch(
      /navigator|language|cookie|matchMedia/,
    );
  });

  it.each([
    ["no preference", {}],
    ["a stored en", { locale: "en" }],
  ])("keeps / in English with %s", (_, storage) => {
    expect(run("/", storage).replacedWith).toBeNull();
  });

  it("replaces / with /uk/ for a stored uk, keeping query and fragment", () => {
    expect(run("/?q=1#f", { locale: "uk" }).replacedWith).toBe("/uk/?q=1#f");
    expect(run("/", { locale: "uk" }).replacedWith).toBe("/uk/");
  });

  it("treats /index.html as the locale-less /", () => {
    expect(run("/index.html?q=1", { locale: "uk" }).replacedWith).toBe(
      "/uk/?q=1",
    );
  });

  it.each(["/en/", "/en/work/fixture-tracer-project/", "/uk/", "/x", "/en/x"])(
    "never redirects the explicit or other URL %s",
    (path) => {
      expect(run(path, { locale: "uk" }).replacedWith).toBeNull();
    },
  );

  it.each([
    ["an invalid value", { locale: "fr" }],
    ["a cased value", { locale: "UK" }],
    ["a padded value", { locale: " uk" }],
    ["a value under another key", { lang: "uk" }],
  ])("ignores %s", (_, storage) => {
    expect(run("/", storage).replacedWith).toBeNull();
  });

  it.each(["getter-throws", "getitem-throws"] as const)(
    "ignores unavailable storage (%s) without throwing",
    (storage) => {
      expect(run("/", storage).replacedWith).toBeNull();
    },
  );

  it("reads the one key and never writes", () => {
    const stores: Record<string, string>[] = [
      {},
      { locale: "uk" },
      { locale: "fr" },
    ];
    for (const storage of stores) {
      expect(run("/", storage).storageCalls).toEqual(["getItem(locale)"]);
    }
  });
});
