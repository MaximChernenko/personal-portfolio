// How the CMS names and explains each Content State (story 8.1; EXPERIENCE.md
// "Content States"). The labels are the PRD names; the explanations are the
// approved text, except Published, which stays accurate for what is built
// today (Owner Decision D4 d): its status beside it arrives with 9.12.
// Explanation copy stays in the CMS, as contracts' visibility.ts records.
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
    explanation: "Your saved version is the published version.",
  },
  published_with_pending_changes: {
    label: "Published with Pending Changes",
    explanation: "Published, but your saved edits are not published yet.",
  },
  unpublished: {
    label: "Unpublished",
    explanation:
      "Withdrawn from the public site; once removal is verified its pages show not-found. Kept so you can publish again.",
  },
} as const satisfies Record<ContentState, ContentStateText>;
