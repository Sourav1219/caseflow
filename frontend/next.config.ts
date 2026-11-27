import type { NextConfig } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  skipTrailingSlashRedirect: true, // Django API URLs end with a slash
  partialPrefetching: true,
  experimental: {
    // Uploads go through the /api proxy. Django allows 10 MB files; multipart adds overhead, and
    // Next silently truncates bodies above this limit once a proxy.ts exists (Phase 6).
    proxyClientMaxBodySize: "12mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      // Django URLs end with "/". ":path*" alone drops the slash and Django answers 301, so keep it
      // explicitly; the second rule covers the rare slash-less URL.
      {
        source: "/api/:path*/",
        destination: `${BACKEND_URL}/api/:path*/`,
      },
      {
        source: "/api/:path*",
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
