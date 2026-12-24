// How the CMS names and explains each Content State (story 8.1; EXPERIENCE.md
// "Content States"). The labels are the PRD names; the explanations are the
// approved text, Published's with its status sentence since story 9.12
// shows the publication status beside it (Owner Decision D4 d). Explanation
// copy stays in the CMS; the status labels are contracts'
// site-publication.ts.
import type { ContentState } from "@portfolio/contracts";

export interface ContentStateText {
  readonly label: string;
  readonly explanation: string;
}

export const CONTENT_STATE_TEXT = {
  draft: {
    label: "Draft",
    explanation: "Never published. Only you can see it.",
  },
  published: {
    label: "Published",
    explanation:
      "Your saved version is the published version. The status beside it says whether the public site shows it yet.",
  },
  published_with_pending_changes: {
    label: "Published with Pending Changes",
    explanation: "Published, but your saved edits are not published yet.",
  },
  unpublished: {
    label: "Unpublished",
    explanation:
      "Withdrawn in the CMS. Public copies may remain accessible until removal is verified. Kept so you can publish again.",
  },
} as const satisfies Record<ContentState, ContentStateText>;
