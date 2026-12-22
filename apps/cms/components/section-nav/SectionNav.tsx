"use client";

// In-page navigation of the Project and Profile editors (refinement
// 2026-12-22; DESIGN.md "Section navigation"): one list of the sections on
// the page (lib/editor-sections.ts), the current one marked as the page
// scrolls. Each width shows it in chrome that is already there and already
// sticky, so it takes no bar or column of its own:
//
// - the nav column (from bp-max): `SectionNav`, under the CMS's own items;
// - the column hidden: `SectionJump` as an icon in the left gutter;
// - below bp-max: `SectionJump` in the action bar.
//
// Neither renders on a page with fewer than two sections.
import {
  Popover,
  PopoverDisclosure,
  usePopoverStore,
  useStoreState,
} from "@ariakit/react";
import { clsx } from "clsx";
import { useRef, type Ref } from "react";
import { SectionsIcon } from "@/components/icons/Icons";
import {
  jumpToSection,
  useCurrentSection,
  useEditorSections,
} from "@/lib/editor-sections";
import { quietIfPointer } from "@/lib/focus";
import styles from "./SectionNav.module.scss";

/** Draft copy. */
export const SECTION_NAV_COPY = {
  label: "On this page",
  jump: "Jump to section",
} as const;

function SectionList({
  currentRef,
  onJump,
}: {
  readonly currentRef?: Ref<HTMLAnchorElement>;
  onJump?(): void;
}) {
  const sections = useEditorSections();
  const current = useCurrentSection();
  return (
    <ul className={styles.list}>
      {sections.map(({ id, name }) => (
        <li key={id}>
          <a
            ref={id === current ? currentRef : undefined}
            href={`#${id}`}
            aria-current={id === current ? "location" : undefined}
            className={styles.link}
            onClick={(event) => {
              event.preventDefault();
              jumpToSection(id);
              onJump?.();
            }}
          >
            {name}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The list in the nav column. */
export function SectionNav() {
  if (useEditorSections().length < 2) return null;
  return (
    <nav aria-label={SECTION_NAV_COPY.label} className={styles.nav}>
      <p aria-hidden="true" className={styles.label}>
        {SECTION_NAV_COPY.label}
      </p>
      <SectionList />
    </nav>
  );
}

export interface SectionJumpProps {
  /** An icon button in the gutter; labelled in the bar, from bp-medium. */
  readonly place: "gutter" | "bar";
  readonly className?: string;
}

/** The button that opens the list. */
export function SectionJump({ place, className }: SectionJumpProps) {
  const available = useEditorSections().length >= 2;
  const popover = usePopoverStore({
    placement: place === "gutter" ? "right-start" : "top-start",
  });
  const open = useStoreState(popover, "open");
  const currentRef = useRef<HTMLAnchorElement>(null);
  if (!available) return null;
  return (
    <>
      <PopoverDisclosure
        store={popover}
        aria-label={place === "gutter" ? SECTION_NAV_COPY.jump : undefined}
        className={clsx(place === "bar" && styles.trigger, className)}
      >
        <SectionsIcon />
        {place === "bar" && (
          <span className={styles.triggerText}>{SECTION_NAV_COPY.jump}</span>
        )}
      </PopoverDisclosure>
      {open && (
        <Popover
          store={popover}
          gutter={4}
          portal={false}
          aria-label={SECTION_NAV_COPY.label}
          className={styles.popover}
          initialFocus={currentRef}
          autoFocusOnShow={(element) => {
            quietIfPointer(element);
            return true;
          }}
        >
          {/* The jump takes focus first, so closing never returns it to the
              button; Escape does. */}
          <SectionList currentRef={currentRef} onJump={() => popover.hide()} />
        </Popover>
      )}
    </>
  );
}
