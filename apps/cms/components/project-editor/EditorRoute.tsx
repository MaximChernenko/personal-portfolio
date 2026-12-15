"use client";

// The editor's route content (story 8.3, D1): `?id=` from the URL. The
// editor's own URL change after a create (`?id=‹new›` by replace) keeps the
// same editor and its content; any other change of `?id=` starts a fresh
// one. `useSearchParams` sits inside the page's Suspense boundary.
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ProjectEditor } from "./ProjectEditor";

export function EditorRoute() {
  const id = useSearchParams().get("id");
  const [instance, setInstance] = useState({ key: 0, id, created: "" });
  // A new `?id=` that is not the one this editor just created.
  if (id !== instance.id && id !== instance.created) {
    setInstance({ key: instance.key + 1, id, created: "" });
  }
  return (
    <ProjectEditor
      key={instance.key}
      initialId={instance.id}
      onCreated={(created) =>
        setInstance((current) => ({ ...current, created }))
      }
    />
  );
}
