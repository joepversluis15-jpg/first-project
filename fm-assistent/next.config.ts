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
    // Uit: met deze cache kan de Tailwind-lader een oude globals.css bouwen. Hij koppelt de nieuwe wijzigingstijd dan
    // aan de oude inhoud uit de cache, en slaat de echte wijziging daarna over. Bouwen duurt zo een paar seconden langer.
    turbopackFileSystemCacheForBuild: false,
    // Screenshots worden in de browser verkleind, maar kunnen nog ~1-3 MB zijn.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
