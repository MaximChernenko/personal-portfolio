import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // AD-8 canonical form: /en/work/<slug>/ is exported as <slug>/index.html.
  trailingSlash: true,
  transpilePackages: ["@portfolio/public-ui"],
};

export default nextConfig;
