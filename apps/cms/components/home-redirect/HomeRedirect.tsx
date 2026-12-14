"use client";

// `/` → `/projects/` once signed in, as a client navigation (the CSP covers
// it, story 8.1). The delayed session-loading status shows while it runs.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SessionLoading } from "@/components/session-loading/SessionLoading";

export const LANDING_PAGE = "/projects/";

export function HomeRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(LANDING_PAGE);
  }, [router]);
  return <SessionLoading />;
}
