// The CMS's few inline icons (story 8.3 UX upgrade): 18px line glyphs on a
// 24-unit grid in `currentColor`, square caps and mitred joins to match the
// technical geometry. Always decorative: every control names itself in text
// or `aria-label`, so each icon is `aria-hidden`.
import type { ReactNode } from "react";

function Icon({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const ArrowLeftIcon = () => (
  <Icon>
    <path d="M20 12H5M11 5l-7 7 7 7" />
  </Icon>
);

export const ChevronDownIcon = () => (
  <Icon>
    <path d="M6 9l6 6 6-6" />
  </Icon>
);

export const ChevronLeftIcon = () => (
  <Icon>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);

export const ChevronRightIcon = () => (
  <Icon>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);

/** A page's sections: entries along a rail. */
export const SectionsIcon = () => (
  <Icon>
    <path d="M4 4v16M9 6h11M9 12h11M9 18h11" />
  </Icon>
);

export const CalendarIcon = () => (
  <Icon>
    <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
  </Icon>
);

export const CheckIcon = () => (
  <Icon>
    <path d="M5 12l5 5 9-10" />
  </Icon>
);

export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const GripIcon = () => (
  <Icon>
    <path
      d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"
      strokeWidth="3"
    />
  </Icon>
);

export const BoldIcon = () => (
  <Icon>
    <path d="M7 4h6a4 4 0 010 8H7zM7 12h7a4 4 0 010 8H7z" />
  </Icon>
);

export const ItalicIcon = () => (
  <Icon>
    <path d="M10 4h8M6 20h8M14 4l-4 16" />
  </Icon>
);

export const InlineCodeIcon = () => (
  <Icon>
    <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
  </Icon>
);

export const CodeBlockIcon = () => (
  <Icon>
    <path d="M3 4h18v16H3zM8 10l-2 2 2 2M16 10l2 2-2 2M13 9l-2 6" />
  </Icon>
);

export const BulletListIcon = () => (
  <Icon>
    <path d="M10 6h11M10 12h11M10 18h11M4 6h.01M4 12h.01M4 18h.01" />
  </Icon>
);

export const OrderedListIcon = () => (
  <Icon>
    <path d="M10 6h11M10 12h11M10 18h11M4 4v4M3 14h3l-3 4h3" />
  </Icon>
);

export const IndentIcon = () => (
  <Icon>
    <path d="M3 4h18M11 10h10M11 14h10M3 20h18M3 9l4 3-4 3z" />
  </Icon>
);

export const OutdentIcon = () => (
  <Icon>
    <path d="M3 4h18M11 10h10M11 14h10M3 20h18M7 9l-4 3 4 3z" />
  </Icon>
);

export const LinkIcon = () => (
  <Icon>
    <path d="M10 14l4-4M9 7l2-2a4 4 0 016 6l-2 2M15 17l-2 2a4 4 0 01-6-6l2-2" />
  </Icon>
);

/** A framed picture: ground line and sun. */
export const ImageIcon = () => (
  <Icon>
    <path d="M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1" />
  </Icon>
);

/** An image at one side of the column, between two lines of text. */
export const AlignLeftIcon = () => (
  <Icon>
    <path d="M3 4h18M3 20h18M3 8.5h10v7H3z" />
  </Icon>
);

export const AlignCenterIcon = () => (
  <Icon>
    <path d="M3 4h18M3 20h18M7 8.5h10v7H7z" />
  </Icon>
);

export const AlignRightIcon = () => (
  <Icon>
    <path d="M3 4h18M3 20h18M11 8.5h10v7H11z" />
  </Icon>
);

/** An image's three sides, in reading order, each with its icon. */
export const IMAGE_ALIGNS = [
  ["left", AlignLeftIcon],
  ["center", AlignCenterIcon],
  ["right", AlignRightIcon],
] as const;

export const ClearFormatIcon = () => (
  <Icon>
    <path d="M6 5h12M12 5l-3 14M4 20L20 4" />
  </Icon>
);

export const UndoIcon = () => (
  <Icon>
    <path d="M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3" />
  </Icon>
);

export const RedoIcon = () => (
  <Icon>
    <path d="M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3" />
  </Icon>
);

/** An arrow up from a tray. */
export const UploadIcon = () => (
  <Icon>
    <path d="M12 16V4M7 9l5-5 5 5M4 15v5h16v-5" />
  </Icon>
);

/** An arrow down to a tray. */
export const DownloadIcon = () => (
  <Icon>
    <path d="M12 4v12M7 11l5 5 5-5M4 15v5h16v-5" />
  </Icon>
);

/** Two arrows around: one thing for another. */
export const ReplaceIcon = () => (
  <Icon>
    <path d="M4 11V8a2 2 0 012-2h13M16 3l3 3-3 3M20 13v3a2 2 0 01-2 2H5M8 21l-3-3 3-3" />
  </Icon>
);

/** A sheet with a folded corner and lines of text. */
export const DocumentIcon = () => (
  <Icon>
    <path d="M14 3H5v18h14V8zM14 3v5h5M8.5 13h7M8.5 17h7" />
  </Icon>
);

export const TrashIcon = () => (
  <Icon>
    <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10.5v6M14 10.5v6" />
  </Icon>
);

export const LockIcon = () => (
  <Icon>
    <path d="M5 11h14v10H5zM8 11V7a4 4 0 018 0v4M12 15v2" />
  </Icon>
);

/** Show password (story 8.1 maintenance, 2026-12-16). */
export const EyeIcon = () => (
  <Icon>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

/** Hide password. */
export const EyeOffIcon = () => (
  <Icon>
    <path d="M9.9 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.6M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </Icon>
);

/** Hide the desktop navigation (the panel slides out to the left). */
export const PanelLeftCloseIcon = () => (
  <Icon>
    <path d="M3 4h18v16H3zM9 4v16M16 9l-3 3 3 3" />
  </Icon>
);

/** Show the desktop navigation. */
export const PanelLeftOpenIcon = () => (
  <Icon>
    <path d="M3 4h18v16H3zM9 4v16M13 9l3 3-3 3" />
  </Icon>
);
