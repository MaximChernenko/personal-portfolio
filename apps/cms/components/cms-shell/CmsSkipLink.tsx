"use client";

// The CMS's skip link (story 19.2): it moves the focus to the page's `main`
// itself, as the CMS's other in-page links do. Followed by the browser, the
// anchor would add a history entry and fire `popstate`, which an editor with
// unsaved changes takes for a way out (lib/unsaved-guard.tsx). Before React
// starts, or without a `main`, the plain anchor works.
import { MAIN_CONTENT_ID, SkipLink } from "@portfolio/public-ui";

export function CmsSkipLink() {
  return (
    <SkipLink
      label="Skip to content"
      onClick={(event) => {
        const main = document.getElementById(MAIN_CONTENT_ID);
        if (main === null) return;
        event.preventDefault();
        main.scrollIntoView();
        main.focus({ preventScroll: true });
      }}
    />
  );
}
