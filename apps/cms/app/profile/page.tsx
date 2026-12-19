import { AuthGate } from "@/components/auth-gate/AuthGate";
import { CmsShell } from "@/components/cms-shell/CmsShell";
import { ProfileEditor } from "@/components/profile-editor/ProfileEditor";

// The Profile editor (story 13.1), behind the sign-in gate. The Singleton
// always exists, so the address carries no id.
export default function ProfilePage() {
  return (
    <AuthGate>
      <CmsShell>
        <ProfileEditor />
      </CmsShell>
    </AuthGate>
  );
}
