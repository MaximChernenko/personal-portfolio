import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate/AuthGate";
import { HomeRedirect } from "@/components/home-redirect/HomeRedirect";

export const metadata: Metadata = { title: "Sign in" };

// The CMS root (story 8.1): signed out, the sign-in gate; signed in, the MVP
// lands on Projects (EXPERIENCE.md, CMS Information Architecture).
export default function HomePage() {
  return (
    <AuthGate title="Projects">
      <HomeRedirect />
    </AuthGate>
  );
}
