// Keyboard helpers shared by the page specs.

// WebKit on macOS follows Safari's default and skips links on Tab; Alt+Tab
// moves through every control. Linux (CI) WebKit tabs to links.
export function tabKey(browserName: string): string {
  return browserName === "webkit" && process.platform === "darwin"
    ? "Alt+Tab"
    : "Tab";
}
