// The sign-in gate on the real API (story 8.1): password then an
// authenticator code (the backup-code sign-in runs serially in
// sign-out.spec.ts), in place at the requested URL; the
// generic, network and throttled failures; the format check before
// anything is sent; axe on each state; 320px reflow; no CSP violation.
import { expect, test, type Page } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_URL,
  expectCentredLoadError,
  expectGate,
  OWNER,
  pageAlert,
  submitPassword,
  totpCode,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { reflowProblems } from "@e2e/support/reflow";

const GENERIC = "Sign-in failed. Check your details and try again.";
const UNREACHABLE =
  "Could not reach the CMS. Check your connection and try again.";

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

/** Every request path the page makes, in order. */
function recordPaths(page: Page): string[] {
  const paths: string[] = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname));
  return paths;
}

test("signs in with password and authenticator code at the requested URL", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const paths = recordPaths(page);
  await page.goto("/projects/?x=1");
  await expectGate(page);
  await expect(page).toHaveTitle("Portfolio CMS");
  await expect(page.getByLabel("Email")).toHaveAttribute(
    "autocomplete",
    "username",
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "autocomplete",
    "current-password",
  );

  await submitPassword(page);
  const code = page.getByLabel("Authenticator code");
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute("autocomplete", "one-time-code");
  await expect(page.getByText(`Signing in as ${OWNER.email}`)).toBeVisible();
  expect(paths, "no Owner request before sign-in").not.toContain(
    "/api/projects",
  );

  // Pasted with a space: normalized before it is sent.
  const totp = await totpCode(request, CMS_URL);
  await code.fill(`${totp.slice(0, 3)} ${totp.slice(3)}`);
  await page.getByRole("button", { name: "Verify code" }).click();

  const heading = page.getByRole("heading", { level: 1, name: "Projects" });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
    "/projects/?x=1",
  );
  await expect(page).toHaveTitle("Portfolio CMS");
  await expect(page.getByRole("table")).toBeVisible();
  const signedIn = paths.indexOf("/api/auth/two-factor/verify-totp");
  expect(signedIn).toBeGreaterThan(-1);
  expect(paths.indexOf("/api/projects")).toBeGreaterThan(signedIn);
  await watch.expectClean();
});

test("a wrong password shows the generic message and keeps the email", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await page.goto("/");
  await expectNoBlockingViolations(page);
  await submitPassword(page, "not the password");
  await expect(pageAlert(page)).toHaveText(GENERIC);
  await expect(page.getByLabel("Email")).toHaveValue(OWNER.email);
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("a wrong code shows the generic message; Start again keeps the email", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await page.goto("/");
  await submitPassword(page);
  await expectNoBlockingViolations(page);
  // Well formed, and never a real code of this step (one wrong code per run).
  const code = page.getByLabel("Authenticator code");
  await code.fill("000000");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(pageAlert(page)).toHaveText(GENERIC);
  await expect(code).toBeFocused();

  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByLabel("Email")).toHaveValue(OWNER.email);
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await expect(pageAlert(page)).toHaveCount(0);
  await watch.expectClean();
});

test("a badly formatted code gets a field error and nothing is sent", async ({
  page,
}) => {
  const watch = await watchPage(page);
  const paths = recordPaths(page);
  await page.goto("/");
  await submitPassword(page);
  const totp = page.getByLabel("Authenticator code");
  await totp.fill("12345");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByText("Enter the 6-digit code")).toBeVisible();
  await expect(totp).toHaveAttribute("aria-invalid", "true");
  await expect(totp).toBeFocused();
  // Dynamic validation: well formed, the error goes as the Owner types,
  // nothing is sent; still badly formed, it stays.
  await totp.fill("1234");
  await expect(page.getByText("Enter the 6-digit code")).toBeVisible();
  await totp.fill("123456");
  await expect(page.getByText("Enter the 6-digit code")).toHaveCount(0);
  await expect(totp).not.toHaveAttribute("aria-invalid");

  await page.getByRole("button", { name: "Use a backup code" }).click();
  const backup = page.getByLabel("Backup code");
  await backup.fill("abc-defg");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(
    page.getByText("Enter a backup code like abcde-fghij"),
  ).toBeVisible();
  await expect(backup).toHaveAttribute("aria-invalid", "true");
  await expectNoBlockingViolations(page);
  expect(paths.filter((path) => path.includes("/two-factor/"))).toEqual([]);
  await watch.expectClean();
});

test("an aborted request shows the network message, not the auth failure", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await page.goto("/");
  // The suite's one interception (plan, Boundaries).
  await page.route("**/api/auth/sign-in/email", (route) => route.abort());
  await submitPassword(page);
  await expect(pageAlert(page)).toHaveText(UNREACHABLE);
  await expect(page.getByLabel("Email")).toHaveValue(OWNER.email);
  await watch.expectClean();
});

test("an unreachable session check says so, and Try again recovers to the gate", async ({
  page,
}) => {
  const watch = await watchPage(page);
  // A network failure: aborted, the only kind of interception here.
  await page.route("**/api/auth/get-session", (route) => route.abort());
  await page.goto("/projects/");
  await expect(pageAlert(page)).toHaveText(UNREACHABLE);
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expect(page.getByRole("navigation", { name: "CMS" })).toHaveCount(0);
  // The whole CMS's load failure: centred where the loading indicator was.
  await expectCentredLoadError(page, 1);
  await expectNoBlockingViolations(page);

  await page.unroute("**/api/auth/get-session");
  await retry.click();
  await expectGate(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in" }),
  ).toBeFocused();
  await watch.expectClean();
});

test("rapid attempts are throttled, never earlier than Retry-After", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await page.goto("/");
  let retryAfter: string | undefined;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const response = page.waitForResponse("**/api/auth/sign-in/email");
    await submitPassword(page, `wrong ${attempt}`);
    const answered = await response;
    if (attempt < 4) {
      expect(answered.status(), `attempt ${attempt}`).toBe(401);
    } else {
      expect(answered.status()).toBe(429);
      retryAfter = answered.headers()["retry-after"];
    }
  }
  expect(retryAfter).toMatch(/^[1-9][0-9]*$/);
  const seconds = Number(retryAfter);
  // The limiter's window is 10 s, so the message states seconds.
  expect(seconds).toBeLessThan(60);
  const alert = pageAlert(page);
  await expect(alert).toHaveText(
    /^Too many attempts\. You can try again in \d+ seconds?\.$/,
  );
  const stated = Number(/in (\d+) second/.exec(await alert.innerText())?.[1]);
  expect(stated).toBeGreaterThanOrEqual(seconds);
  // No automatic retry: the button stays usable and nothing else was sent.
  await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("the gate reflows at 320px without horizontal scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expectGate(page);
  expect(await reflowProblems(page)).toEqual([]);
  await submitPassword(page, "");
  await expect(page.getByText("Enter your password")).toBeVisible();
  expect(await reflowProblems(page)).toEqual([]);
});

test("the password can be shown and hidden without losing it or submitting", async ({
  page,
}) => {
  const paths = recordPaths(page);
  await page.goto("/");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("typed secret");
  await expect(password).toHaveAttribute("type", "password");
  const show = page.getByRole("button", { name: "Show password" });
  await show.click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("typed secret");
  const hide = page.getByRole("button", { name: "Hide password" });
  await expect(hide).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("typed secret");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await expect(password).toHaveAttribute("name", "password");
  expect(paths.filter((path) => path.includes("/sign-in/"))).toEqual([]);
});
