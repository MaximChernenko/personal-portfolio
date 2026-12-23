import type { NextConfig } from "next";
import { generateBuildId } from "@/lib/build-id";

const nextConfig: NextConfig = {
  // AD-1, AD-20: the CMS is a static export that apps/api serves from memory
  // (apps/api/src/adapters/http/cms-static.ts), in the same image.
  output: "export",
  // As apps/site: a page is exported as <route>/index.html and served at
  // <route>/, the one canonical form.
  trailingSlash: true,
  // The API refuses an export with a name that starts with `-`.
  generateBuildId: () => generateBuildId(),
  transpilePackages: ["@portfolio/public-ui"],
};

export default nextConfig;
