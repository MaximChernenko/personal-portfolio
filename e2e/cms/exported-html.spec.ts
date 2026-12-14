// Session unknown → loading status only (story 8.1): the exported HTML of
// each page, before any script runs, holds the neutral loading status and
// nothing protected: no CMS nav, no list, no sign-in form, no Sign out.
import { expect, test } from "@playwright/test";

for (const path of ["/", "/projects/"]) {
  test(`the exported HTML of ${path} shows only the loading status`, async ({
    request,
  }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    // The markup only: inline scripts carry the framework's payload.
    const html = (await response.text()).replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/g,
      "",
    );
    expect(html).toMatch(/<p role="status">Loading…<\/p>/);
    expect(html).not.toMatch(/<nav\b/);
    expect(html).not.toContain('aria-label="CMS"');
    expect(html).not.toMatch(/<table\b/);
    expect(html).not.toMatch(/<form\b/);
    expect(html).not.toContain("Sign out");
  });
}
