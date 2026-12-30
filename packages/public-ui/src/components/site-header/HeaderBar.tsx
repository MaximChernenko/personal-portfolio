"use client";

// The header's client leaf (story 17.2; DESIGN.md Header, compact sticky and
// Header menu): it lays out the parts SiteHeader renders and turns them into
// the compact bar once the full header has scrolled away. One set of controls:
// the bar is the same element, taken out of the flow, while the <header> keeps
// its height, so nothing in the page moves. Below the one-row width the bar
// keeps the surname, Contact and Menu, and the header's second row becomes the
// Menu's sheet. Imports React, clsx and its styles only (`check:bundle`).
//
// The server and the first client render are the full header, which is also
// the no-JavaScript form: it stays at the page's top and everything works.
import {
  type FocusEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { clsx } from "clsx";
import { HeaderLayout, useHeaderDisclosure } from "#components/header-layout";
import { maySticky, showsCompact } from "./sticky";
import styles from "./SiteHeader.module.scss";

export interface HeaderBarProps {
  identity: ReactNode;
  /** Contact, before the page links: its place in the narrow layout. */
  narrowContact?: ReactNode;
  /** The page links, the one-row layout's Contact and the switches. */
  links?: ReactNode;
  /** The Menu button's name, e.g. "Menu". */
  menuLabel: string;
  /** The sheet's id, fixed, so the site and CMS Preview render one markup. */
  menuId: string;
}

/** What the page keeps clear for the bar: scroll padding, the section rail. */
const STICKY_HEIGHT = "--sticky-header";

/** The layout with the Menu: compact, and too narrow for one row. */
const NARROW_BAR = "compact narrow";

/** Focus leaves this much around a control: the ring's offset and width. */
const FOCUS_RING = 6;

export function HeaderBar({
  identity,
  narrowContact,
  links,
  menuLabel,
  menuId,
}: HeaderBarProps) {
  const header = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState("");

  useLayoutEffect(() => {
    const host = header.current!;
    const box = bar.current!;
    const root = document.documentElement;
    let sticky = false;
    let width = 0;
    let fullHeight = 0;
    let barHeight = 0;

    const isCompact = () => host.dataset.compact !== undefined;
    const layoutNow = () =>
      `${isCompact() ? "compact" : "full"} ${getComputedStyle(box.firstElementChild!).getPropertyValue("--header-layout").trim()}`;
    const heightOf = (element: Element) =>
      element.getBoundingClientRect().height;

    // Both layouts' real heights, never token values: text size, zoom and a
    // long name change them. Within one task, so nothing is painted.
    const measure = () => {
      const compact = isCompact();
      delete host.dataset.compact;
      host.style.removeProperty("height");
      fullHeight = heightOf(host);
      width = host.clientWidth;
      // The page keeps its height throughout, so its scroll position holds.
      host.style.height = `${fullHeight}px`;
      host.dataset.compact = "";
      barHeight = heightOf(box);
      if (compact) return;
      delete host.dataset.compact;
      host.style.removeProperty("height");
    };

    // The full header reaches down to its open panel's end: the swap closes
    // the panel, so it waits until that has scrolled away too. Otherwise Tab
    // through a tall panel (enlarged text) would close it.
    const headerBottom = () => {
      const open = host
        .querySelector('[aria-expanded="true"]')
        ?.getAttribute("aria-controls");
      const panel = open ? document.getElementById(open) : null;
      return Math.max(
        host.getBoundingClientRect().bottom,
        panel?.getBoundingClientRect().bottom ?? 0,
      );
    };

    // In the frame of the change, so an open panel closes with it. On mount
    // React is still rendering and nothing is open.
    const announce = (mounting: boolean) => {
      if (mounting) setLayout(layoutNow());
      else flushSync(() => setLayout(layoutNow()));
    };

    const sync = (animate: boolean) => {
      const compact = isCompact();
      const bottom = compact
        ? host.getBoundingClientRect().bottom
        : headerBottom();
      const next = sticky && showsCompact({ compact, bottom, bar: barHeight });
      if (next === compact) return;
      if (next) {
        host.style.height = `${fullHeight}px`;
        host.dataset.compact = animate ? "enter" : "";
        delete host.dataset.returned;
      } else {
        delete host.dataset.compact;
        host.style.removeProperty("height");
        // The full header's own row fades in where the bar was.
        if (animate) host.dataset.returned = "";
      }
    };

    const settle = (mounting: boolean) => {
      const expected = isCompact() ? barHeight : fullHeight;
      if (
        host.clientWidth !== width ||
        Math.abs(heightOf(box) - expected) > 0.5
      ) {
        measure();
      }
      sticky = maySticky(barHeight, root.clientHeight);
      root.style.setProperty(STICKY_HEIGHT, sticky ? `${barHeight}px` : "0px");
      sync(false);
      announce(mounting);
    };
    const resize = () => settle(false);
    const onScroll = () => {
      const compact = isCompact();
      sync(true);
      if (isCompact() !== compact) announce(false);
    };

    // A control under the bar is in the viewport, so not every browser scrolls
    // to it (WCAG 2.4.11).
    const onFocusIn = ({ target }: globalThis.FocusEvent) => {
      requestAnimationFrame(() => {
        if (
          isCompact() &&
          target instanceof HTMLElement &&
          target === document.activeElement &&
          !host.contains(target) &&
          target.matches(":focus-visible") &&
          target.getBoundingClientRect().top < barHeight + FOCUS_RING
        ) {
          target.scrollIntoView({ block: "nearest" });
        }
      });
    };

    settle(true);
    // Opened at an anchor before this ran: its section is under the bar.
    const id = window.location.hash.slice(1);
    const target = id === "" ? null : document.getElementById(id);
    const top = target?.getBoundingClientRect().top;
    if (top !== undefined && top > -2 && top < barHeight) {
      target!.scrollIntoView();
      settle(true);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(box);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocusIn);
      root.style.removeProperty(STICKY_HEIGHT);
      delete host.dataset.compact;
      delete host.dataset.returned;
      host.style.removeProperty("height");
    };
  }, []);

  return (
    <header ref={header} className={styles.header}>
      <div ref={bar} className={styles.bar}>
        <div className={styles.row}>
          <HeaderLayout value={layout}>
            {identity}
            {narrowContact}
            {links !== undefined && (
              <Menu label={menuLabel} id={menuId}>
                {links}
              </Menu>
            )}
          </HeaderLayout>
        </div>
      </div>
    </header>
  );
}

/**
 * The Menu button and the links it shows in the compact narrow bar; in every
 * other layout the button is not drawn and the links are the header's own.
 * Non-modal, with Contact's closing rules (EXPERIENCE.md Disclosures).
 */
function Menu({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const { open, setOpen, moves } = useHeaderDisclosure(sheet, button);
  // Only the compact narrow bar has a sheet; elsewhere these are the header's
  // own links, never `inert`.
  const closed = useContext(HeaderLayout) === NARROW_BAR && !open;

  const close = useCallback(
    (returnFocus: boolean) => {
      setOpen(false);
      if (returnFocus) button.current?.focus();
    },
    [setOpen],
  );

  useEffect(() => {
    if (!open) return undefined;
    // Focus moves into the menu on open (EXPERIENCE.md Header menu). It is
    // still sliding out from under the bar, so nothing may scroll to it.
    sheet.current
      ?.querySelector<HTMLElement>("a, button")
      ?.focus({ preventScroll: true });
    const inGroup = (node: EventTarget | null) =>
      node instanceof Node &&
      (button.current?.contains(node) === true ||
        sheet.current?.contains(node) === true);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close(sheet.current?.contains(document.activeElement) === true);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!inGroup(event.target)) close(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, close]);

  // Focus moving to anything outside the button and sheet closes it; focus
  // leaving the document (no related target) does not.
  const onBlur = ({ relatedTarget }: FocusEvent) => {
    if (
      open &&
      relatedTarget instanceof Node &&
      button.current?.contains(relatedTarget) !== true &&
      sheet.current?.contains(relatedTarget) !== true
    ) {
      close(false);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={clsx(styles.menuButton, open && styles.expanded)}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        onBlur={onBlur}
      >
        <svg
          className={styles.menuIcon}
          viewBox="0 0 14 14"
          aria-hidden="true"
          focusable="false"
        >
          <path d={open ? "M2 2l10 10M12 2L2 12" : "M1 3h12M1 7h12M1 11h12"} />
        </svg>
        <span className="visually-hidden">{label}</span>
      </button>
      <div className={styles.window}>
        <div
          ref={sheet}
          id={id}
          className={clsx(
            styles.links,
            open && styles.open,
            moves && styles.moves,
          )}
          inert={closed}
          onBlur={onBlur}
        >
          {children}
        </div>
      </div>
    </>
  );
}
