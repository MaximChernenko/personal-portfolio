// CMS browser-test helpers (story 8.1). The CMS runs on the API's test
// server (apps/api/src/testing/e2e-server.ts, started by
// playwright.config.ts) on real PostgreSQL, with production's rate limiter,
// lockout and TOTP replay claims. Nothing here intercepts the browser's
// requests; the only interception in the CMS specs is one aborted request
// for the network-error case.
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { captureCsp } from "./csp";

/** The servers' origins (playwright.config.ts): seeded, empty, editor. */
export const CMS_URL = "http://localhost:3101";
export const CMS_EMPTY_URL = "http://localhost:3102";
export const CMS_EDITOR_URL = "http://localhost:3103";

/**
 * The Owner the test server enrols: apps/api/src/testing/owner-fixture.ts
 * (OWNER_EMAIL, OWNER_PASSWORD). A mismatch fails every sign-in.
 */
export const OWNER = {
  email: "owner@example.org",
  password: "correct horse battery staple",
} as const;

/** The shared signed-in browser state (e2e/cms/auth.setup.ts; gitignored). */
export const OWNER_STATE = "e2e/.auth/cms-owner.json";

/** The editor server's signed-in state (e2e/cms/editor.setup.ts; gitignored). */
export const EDITOR_STATE = "e2e/.auth/cms-editor-owner.json";

/** The seeded server's Projects, one per Content State, as the list shows them. */
export const SEEDED_ROWS = [
  { title: "Untitled project", state: "Draft" },
  { title: "Sample published project", state: "Published" },
  {
    title: "Sample project with pending changes",
    state: "Published with Pending Changes",
  },
  { title: "Sample unpublished project", state: "Unpublished" },
] as const;

let clients = 0;

/**
 * A client address of this test's own (one trusted proxy hop: the API keys
 * its rate limiter on it), unique per worker and call.
 */
export function clientAddress(workerIndex: number): string {
  clients += 1;
  return `10.${(workerIndex % 200) + 1}.${Math.floor(clients / 250) % 250}.${(clients % 250) + 1}`;
}

/** Gives the page's requests a limiter key of their own. */
export async function useOwnClient(
  page: Page,
  workerIndex: number,
): Promise<string> {
  const address = clientAddress(workerIndex);
  await page.setExtraHTTPHeaders({ "x-forwarded-for": address });
  return address;
}

/** A code from a server's `/__test/e2e/` probe; each is handed out once. */
async function probe(
  request: APIRequestContext,
  baseURL: string,
  kind: "totp-code" | "backup-code",
): Promise<string> {
  const response = await request.post(`${baseURL}/__test/e2e/${kind}`);
  expect(response.status(), `${kind} probe`).toBe(200);
  return ((await response.json()) as { code: string }).code;
}

export const totpCode = (request: APIRequestContext, baseURL: string) =>
  probe(request, baseURL, "totp-code");
export const backupCode = (request: APIRequestContext, baseURL: string) =>
  probe(request, baseURL, "backup-code");

/** The sign-in gate's first step, filled and submitted. */
export async function submitPassword(
  page: Page,
  password: string = OWNER.password,
): Promise<void> {
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Password, then a backup code from the probe: a full sign-in. */
export async function signInWithBackupCode(
  page: Page,
  request: APIRequestContext,
  baseURL: string,
): Promise<void> {
  await submitPassword(page);
  await page.getByRole("button", { name: "Use a backup code" }).click();
  await page.getByLabel("Backup code").fill(await backupCode(request, baseURL));
  await page.getByRole("button", { name: "Verify code" }).click();
}

/**
 * The page's own alert: inside `main` (Next.js's route announcer, outside
 * it, is an alert too).
 */
export const pageAlert = (page: Page) =>
  page.getByRole("main").getByRole("alert");

/** The sign-in gate is showing at the current URL. */
export async function expectGate(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in" }),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "CMS" })).toHaveCount(0);
}

/**
 * Records CSP violations and page errors from the first navigation on, and
 * checks the CMS HTML responses carry the hash policy.
 */
export async function watchPage(page: Page) {
  const csp = await captureCsp(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const policies: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "document") {
      policies.push(response.headers()["content-security-policy"] ?? "");
    }
  });
  return {
    /** No violation, no page error, and every document under the policy. */
    async expectClean(): Promise<void> {
      expect(await csp.violations(), "CSP violations").toEqual([]);
      expect(pageErrors, "uncaught page errors").toEqual([]);
      expect(policies.length, "documents loaded").toBeGreaterThan(0);
      for (const policy of policies) {
        expect(policy).toMatch(/^default-src 'self'; script-src 'self'/);
        expect(policy).not.toContain("unsafe-inline");
      }
    },
  };
}

/** A Project's stored body and governance, as the save tier takes them. */
export interface ProjectContent {
  readonly body: Record<string, unknown>;
  readonly governance: Record<string, unknown>;
}

/** A stored Project as the test routes return it, with its ETag. */
export interface StoredProject extends ProjectContent {
  readonly id: string;
  readonly contentState: string;
  readonly etag: string;
}

/**
 * The editor server's CSRF-free test routes (`/__test/api/projects`, story
 * 5.2): the production handlers as `public`, for seeding a Project, reading
 * what is stored and saving, publishing or discarding from "elsewhere".
 * Never the browser's session.
 */
const TEST_PROJECTS = `${CMS_EDITOR_URL}/__test/api/projects`;

async function stored(
  response: Awaited<ReturnType<APIRequestContext["get"]>>,
  what: string,
): Promise<StoredProject> {
  expect(response.ok(), `${what}: ${response.status()}`).toBe(true);
  const item = (await response.json()) as Omit<StoredProject, "etag">;
  return { ...item, etag: response.headers()["etag"] ?? "" };
}

/** Creates a Draft Project with this content. */
export async function seedProject(
  request: APIRequestContext,
  content: ProjectContent,
): Promise<StoredProject> {
  return stored(
    await request.post(TEST_PROJECTS, { data: content }),
    "seeding a Project",
  );
}

/** Reads a Project as stored. */
export async function readProject(
  request: APIRequestContext,
  id: string,
): Promise<StoredProject> {
  return stored(await request.get(`${TEST_PROJECTS}/${id}`), "reading");
}

/** Saves a Project from outside the browser, as another client would. */
export async function saveElsewhere(
  request: APIRequestContext,
  id: string,
  etag: string,
  content: ProjectContent,
): Promise<StoredProject> {
  return stored(
    await request.put(`${TEST_PROJECTS}/${id}`, {
      data: content,
      headers: { "if-match": etag },
    }),
    "saving elsewhere",
  );
}

/** Publishes a Project from outside the browser (story 9.5's handler). */
export async function publishElsewhere(
  request: APIRequestContext,
  id: string,
  etag: string,
): Promise<StoredProject> {
  return stored(
    await request.post(`${TEST_PROJECTS}/${id}/publish`, {
      headers: { "if-match": etag },
    }),
    "publishing elsewhere",
  );
}

/** Discards a Project's Pending Changes from outside the browser (story 5.7). */
export async function discardElsewhere(
  request: APIRequestContext,
  id: string,
  etag: string,
): Promise<StoredProject> {
  return stored(
    await request.post(`${TEST_PROJECTS}/${id}/discard`, {
      headers: { "if-match": etag },
    }),
    "discarding elsewhere",
  );
}

/** Every Project id on the editor server. */
export async function projectIds(
  request: APIRequestContext,
): Promise<string[]> {
  const response = await request.get(TEST_PROJECTS);
  expect(response.ok()).toBe(true);
  const list = (await response.json()) as { items: { id: string }[] };
  return list.items.map((item) => item.id);
}

/**
 * Records the document title from the first paint on: every value it takes
 * (a MutationObserver on the head), across this page's documents.
 */
export async function recordTitles(
  page: Page,
): Promise<() => Promise<string[]>> {
  const seen: string[] = [];
  await page.exposeFunction("__recordTitle", (title: string) => {
    if (seen[seen.length - 1] !== title) seen.push(title);
  });
  await page.addInitScript(() => {
    const record = (window as unknown as { __recordTitle(t: string): void })
      .__recordTitle;
    let last: string | null = null;
    const check = () => {
      // An empty value is the parser between the element and its text.
      const title = document.querySelector("title")?.textContent ?? "";
      if (title !== "" && title !== last) {
        last = title;
        record(title);
      }
    };
    new MutationObserver(check).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    document.addEventListener("DOMContentLoaded", check);
  });
  return async () => [...seen];
}
