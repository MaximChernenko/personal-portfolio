import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate/AuthGate";
import { ProfilePreviewRoute } from "@/components/profile-preview/ProfilePreview";

// Profile Preview (story 13.1), behind the sign-in gate: `?locale=en|uk`.
// No CMS shell: the Preview bar sits directly above the public header
// (AD-13, EXPERIENCE.md Preview bar), as in Project Preview.
export default function PreviewProfilePage() {
  return (
    <AuthGate>
      <Suspense fallback={null}>
        <ProfilePreviewRoute />
      </Suspense>
    </AuthGate>
  );
}
