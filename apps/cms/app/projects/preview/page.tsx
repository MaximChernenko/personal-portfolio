import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate/AuthGate";
import { PreviewRoute } from "@/components/preview/PreviewPage";

// Project Preview (story 8.8), behind the sign-in gate: `?id=‹id›` and
// `?locale=en|uk` (8.1 D1: one static route, the id in the query string).
// No CMS shell: the Preview bar sits directly above the public header
// (AD-13, EXPERIENCE.md Preview bar).
export default function PreviewProjectPage() {
  return (
    <AuthGate>
      <Suspense fallback={null}>
        <PreviewRoute />
      </Suspense>
    </AuthGate>
  );
}
