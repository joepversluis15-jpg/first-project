import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // Screenshots worden in de browser verkleind, maar kunnen nog ~1-3 MB zijn.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
