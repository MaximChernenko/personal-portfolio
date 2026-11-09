import type { Metadata } from "next";
import "@portfolio/public-ui/tokens.css";

export const metadata: Metadata = {
  title: "Portfolio",
  description: "Placeholder public site",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
