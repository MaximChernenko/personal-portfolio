import type { ReactNode } from "react";

export interface ExternalLinkProps {
  /** An already validated `https:` or `mailto:` destination. */
  readonly href: string;
  /**
   * The visually hidden note an `https:` link ends with, in the page's
   * Locale, e.g. "(opens in a new tab)".
   */
  readonly newTab: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** Whether a link to `href` opens in a new tab: other websites do. */
export function opensInNewTab(href: string): boolean {
  return href.startsWith("https://");
}

/**
 * A link to another website or a mail client (EXPERIENCE.md "Links", Owner
 * Decision 2026-12-16): an `https:` link opens in a new tab, with
 * `noopener noreferrer` and the note in its accessible name; a `mailto:`
 * link keeps the normal behaviour. Internal links never use this.
 */
export function ExternalLink({
  href,
  newTab,
  className,
  children,
}: ExternalLinkProps) {
  const external = opensInNewTab(href);
  return (
    <a
      className={className}
      href={href}
      target={external ? "_blank" : undefined}
      rel="noopener noreferrer"
    >
      {children}
      {external && <span className="visually-hidden"> {newTab}</span>}
    </a>
  );
}
