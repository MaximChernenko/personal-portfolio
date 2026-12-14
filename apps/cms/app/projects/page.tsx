import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate/AuthGate";
import { CmsShell } from "@/components/cms-shell/CmsShell";
import { ProjectList } from "@/components/project-list/ProjectList";

export const metadata: Metadata = { title: "Projects" };

// The Project list (story 8.1), behind the sign-in gate.
export default function ProjectsPage() {
  return (
    <AuthGate title="Projects">
      <CmsShell current="projects">
        <ProjectList />
      </CmsShell>
    </AuthGate>
  );
}
