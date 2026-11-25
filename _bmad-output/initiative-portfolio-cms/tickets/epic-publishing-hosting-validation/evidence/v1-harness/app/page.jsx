import Link from "next/link";
import { release } from "../lib/release.mjs";

// Locale-less "/": English content; the locale head script may redirect.
export default function RootPage() {
  return (
    <main>
      <h1>V1 fixture ({release()})</h1>
      <p>
        <Link href="/en/">English</Link> · <Link href="/uk/">Українська</Link>
      </p>
    </main>
  );
}
