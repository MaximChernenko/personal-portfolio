import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate/AuthGate";
import { CmsShell } from "@/components/cms-shell/CmsShell";
import { EditorRoute } from "@/components/project-editor/EditorRoute";

// The Project editor (story 8.3), behind the sign-in gate: `?id=‹id›` edits
// a Project, no id starts a new one (8.1 D1: one static route, the id in the
// query string).
export default function EditProjectPage() {
  return (
    <AuthGate>
      <CmsShell current="projects" exact={false}>
        <Suspense fallback={null}>
          <EditorRoute />
        </Suspense>
      </CmsShell>
    </AuthGate>
  );
}
