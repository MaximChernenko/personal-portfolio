// Story 17.1 I/O matrix, store level: who writes the choice, and what an open
// page follows. A fake window and document; a fresh module for each page.
import { afterEach, describe, expect, it, vi } from "vitest";

type Theme = "dark" | "light";
type Handler = (event: Record<string, unknown>) => void;

/** One loaded page: its store, and what can happen to it. */
async function openPage(options: {
  system?: Theme;
  stored?: string;
  storage?: "works" | "throws";
}) {
  const { storage = "works" } = options;
  let system = options.system ?? "dark";
  const items = new Map<string, string>();
  if (options.stored !== undefined) items.set("theme", options.stored);
  const guard = () => {
    if (storage === "throws") throw new Error("SecurityError");
  };
  const writes: string[] = [];
  // Each target holds its own listeners: `matchMedia()` returns a new one
  // every time, so a handler can only be removed from the one it was added to.
  const targets: { name: string; events: Map<string, Set<Handler>> }[] = [];
  const target = (name: string) => {
    const events = new Map<string, Set<Handler>>();
    targets.push({ name, events });
    return {
      addEventListener: (type: string, handler: Handler) => {
        events.set(type, (events.get(type) ?? new Set()).add(handler));
      },
      removeEventListener: (type: string, handler: Handler) => {
        events.get(type)?.delete(handler);
      },
    };
  };
  const emit = (
    name: string,
    type: string,
    event: Record<string, unknown> = {},
  ) => {
    for (const { events } of targets.filter((t) => t.name === name)) {
      for (const handler of events.get(type) ?? []) handler(event);
    }
  };
  const stored = options.stored;
  const attributes = new Map<string, string>([
    [
      "data-theme",
      storage === "works" && (stored === "light" || stored === "dark")
        ? stored
        : system,
    ],
  ]);
  vi.stubGlobal("window", {
    ...target("window"),
    localStorage: {
      getItem: (key: string) => {
        guard();
        return items.get(key) ?? null;
      },
      setItem: (key: string, value: string) => {
        guard();
        writes.push(`${key}=${value}`);
        items.set(key, value);
      },
    },
    matchMedia: () => ({
      ...target("system"),
      get matches() {
        return system === "light";
      },
    }),
  });
  vi.stubGlobal("document", {
    documentElement: {
      getAttribute: (name: string) => attributes.get(name) ?? null,
      setAttribute: (name: string, value: string) =>
        attributes.set(name, value),
    },
  });
  vi.resetModules();
  const store = await import("./store");
  const listener = vi.fn();
  const unsubscribe = store.subscribeTheme(listener);
  return {
    store,
    listener,
    unsubscribe,
    writes,
    shown: () => {
      expect(store.pageTheme()).toBe(attributes.get("data-theme"));
      return attributes.get("data-theme");
    },
    systemTurns: (next: Theme) => {
      system = next;
      emit("system", "change");
    },
    /** Another document of this origin changed the storage. */
    elsewhere: (value: string | null, key: string | null = "theme") => {
      if (key === null) items.clear();
      else if (value === null) items.delete(key);
      else items.set(key, value);
      emit("window", "storage", { key });
    },
    storeQuietly: (value: string) => items.set("theme", value),
    restored: (persisted: boolean) => emit("window", "pageshow", { persisted }),
    handlers: () =>
      targets
        .flatMap(({ events }) => [...events.values()])
        .reduce((n, set) => n + set.size, 0),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("the theme store", () => {
  it("applies and stores an explicit choice, and tells its listeners once", async () => {
    const page = await openPage({ system: "dark" });
    expect(page.writes).toEqual([]);
    page.store.chooseTheme("light");
    expect(page.shown()).toBe("light");
    expect(page.writes).toEqual(["theme=light"]);
    expect(page.listener).toHaveBeenCalledTimes(1);
  });

  it("follows a system change only while nothing is stored, and never writes it", async () => {
    const page = await openPage({ system: "dark" });
    page.systemTurns("light");
    expect(page.shown()).toBe("light");
    expect(page.writes).toEqual([]);
    page.store.chooseTheme("light");
    page.systemTurns("dark");
    expect(page.shown()).toBe("light");
  });

  it("keeps a choice stored earlier through a system change", async () => {
    const page = await openPage({ system: "dark", stored: "dark" });
    page.systemTurns("light");
    expect(page.shown()).toBe("dark");
  });

  it("follows another tab's choice, its removal and a cleared storage; other keys change nothing", async () => {
    const page = await openPage({ system: "dark" });
    page.elsewhere("light");
    expect(page.shown()).toBe("light");
    page.elsewhere("uk", "locale");
    expect(page.shown()).toBe("light");
    page.elsewhere(null);
    expect(page.shown()).toBe("dark");
    page.elsewhere("light");
    page.elsewhere(null, null);
    expect(page.shown()).toBe("dark");
    expect(page.writes).toEqual([]);
  });

  it("re-reads the choice when Back or Forward restores the page", async () => {
    const page = await openPage({ system: "dark" });
    page.storeQuietly("light");
    page.restored(false);
    expect(page.shown()).toBe("dark");
    page.restored(true);
    expect(page.shown()).toBe("light");
  });

  it("ignores an invalid stored value", async () => {
    const page = await openPage({ system: "light", stored: "blue" });
    expect(page.shown()).toBe("light");
  });

  it("without storage: follows the system, and a choice still lasts for the page", async () => {
    const page = await openPage({ system: "light", storage: "throws" });
    expect(page.shown()).toBe("light");
    page.store.chooseTheme("dark");
    expect(page.shown()).toBe("dark");
    page.systemTurns("dark");
    page.systemTurns("light");
    expect(page.shown()).toBe("dark");
  });

  it("catches up, at the first listener, with a change since the head script", async () => {
    const page = await openPage({ system: "dark" });
    page.unsubscribe();
    expect(page.handlers()).toBe(0);
    page.storeQuietly("light");
    expect(page.shown()).toBe("dark");
    page.store.subscribeTheme(() => undefined);
    expect(page.shown()).toBe("light");
  });
});
