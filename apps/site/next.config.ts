import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  transpilePackages: ["@portfolio/public-ui"],
};

export default nextConfig;
