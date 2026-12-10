import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AD-1, AD-20: the CMS is a static export that apps/api serves from memory
  // (apps/api/src/adapters/http/cms-static.ts), in the same image.
  output: "export",
  // As apps/site: a page is exported as <route>/index.html and served at
  // <route>/, the one canonical form.
  trailingSlash: true,
  transpilePackages: ["@portfolio/public-ui"],
};

export default nextConfig;
