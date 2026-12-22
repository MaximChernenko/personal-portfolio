// Story 17.1 I/O matrix, script level: the theme head script of both apps
// (`@portfolio/public-ui/theme`), evaluated in `node:vm` (as
// locale-head-script.test.ts does). First paint, reload and CSP are in
// e2e/site/theme.spec.ts and e2e/cms/theme.spec.ts.
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import {
  THEME_HEAD_SCRIPT,
  THEME_STORAGE_KEY,
} from "@portfolio/public-ui/theme";

interface Page {
  storage?: Record<string, string> | "getter-throws" | "getitem-throws";
  system?: "light" | "dark" | "unavailable";
}

/** The `data-theme` the script sets, and every storage call it made. */
function run({ storage = {}, system = "dark" }: Page) {
  const calls: string[] = [];
  const attributes: Record<string, string> = {};
  const store = new Proxy(
    {},
    {
      get: (_, method: string) => (key: string) => {
        calls.push(`${method}(${key})`);
        if (storage === "getitem-throws") throw new Error("SecurityError");
        return typeof storage === "object" ? (storage[key] ?? null) : null;
      },
    },
  );
  const context: Record<string, unknown> = {
    document: {
      documentElement: {
        setAttribute: (name: string, value: string) => {
          attributes[name] = value;
        },
      },
    },
  };
  context.window = context;
  if (system !== "unavailable") {
    context.matchMedia = (query: string) => ({
      matches: query === `(prefers-color-scheme: ${system})`,
    });
  }
  Object.defineProperty(context, "localStorage", {
    get() {
      if (storage === "getter-throws") throw new Error("SecurityError");
      return store;
    },
  });
  vm.runInNewContext(THEME_HEAD_SCRIPT, context);
  return { attributes, calls };
}

const theme = (page: Page) => run(page).attributes["data-theme"];

describe("THEME_HEAD_SCRIPT", () => {
  it("is one constant expression that reads the one key and never writes", () => {
    expect(THEME_HEAD_SCRIPT).toContain(`getItem('${THEME_STORAGE_KEY}')`);
    expect(THEME_HEAD_SCRIPT).not.toMatch(/\$\{|setItem|removeItem|cookie/);
    expect(run({ storage: { theme: "light" } })).toEqual({
      attributes: { "data-theme": "light" },
      calls: ["getItem(theme)"],
    });
  });

  it("follows the system with nothing stored", () => {
    expect(theme({ system: "light" })).toBe("light");
    expect(theme({ system: "dark" })).toBe("dark");
  });

  it("lets a stored choice win over the system", () => {
    expect(theme({ storage: { theme: "light" }, system: "dark" })).toBe(
      "light",
    );
    expect(theme({ storage: { theme: "dark" }, system: "light" })).toBe("dark");
  });

  it.each(["blue", "", "Light", " dark"])("ignores the value %j", (value) => {
    expect(theme({ storage: { theme: value }, system: "light" })).toBe("light");
    expect(theme({ storage: { theme: value }, system: "dark" })).toBe("dark");
  });

  it.each(["getter-throws", "getitem-throws"] as const)(
    "follows the system when storage is unavailable (%s)",
    (storage) => {
      expect(theme({ storage, system: "light" })).toBe("light");
      expect(theme({ storage, system: "dark" })).toBe("dark");
    },
  );

  it("falls back to Dark without matchMedia", () => {
    expect(theme({ system: "unavailable" })).toBe("dark");
  });
});
