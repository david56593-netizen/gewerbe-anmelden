import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  // Die Startseite mit dem Antrag ist eine statische Datei (public/index.html, siehe scripts/copy-static.mjs).
  async rewrites() {
    return [{ source: "/", destination: "/index.html" }];
  },
  // Der Vordruck wird auch serverseitig gebraucht (PDF in der Verwaltung).
  outputFileTracingIncludes: { "/admin/**": ["./gewa1.pdf"], "/api/auftrag": ["./gewa1.pdf"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};

export default nextConfig;
