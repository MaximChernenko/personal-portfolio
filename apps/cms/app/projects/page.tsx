import { AuthGate } from "@/components/auth-gate/AuthGate";
import { CmsShell } from "@/components/cms-shell/CmsShell";
import { ProjectList } from "@/components/project-list/ProjectList";

// The Project list (story 8.1), behind the sign-in gate.
export default function ProjectsPage() {
  return (
    <AuthGate>
      <CmsShell current="projects">
        <ProjectList />
      </CmsShell>
    </AuthGate>
  );
}
