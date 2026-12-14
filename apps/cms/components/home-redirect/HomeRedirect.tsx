"use client";

// `/` → `/projects/` once signed in, as a client navigation (the CSP covers
// it, story 8.1). A neutral status shows while it runs.
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export const LANDING_PAGE = "/projects/";

export function HomeRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(LANDING_PAGE);
  }, [router]);
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1}>
      <p role="status">Loading…</p>
    </main>
  );
}
