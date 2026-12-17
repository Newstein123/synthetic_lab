import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the e2e server (mock AI, port 3100) run next to a normal dev server.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  serverExternalPackages: ["ws"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
