import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Green Legacy : broadband.energy lit ces réglages pour afficher la même version du jeu (docs/green-legacy.md).
  headers() {
    return [{ source: "/jeux/green-legacy/reglages.json", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] }];
  },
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
