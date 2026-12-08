import type { NextConfig } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The dev badge sat on top of the sidebar's collapse button (bottom left), so a collapsed sidebar
  // couldn't be opened again. Build and runtime errors still show their overlay.
  devIndicators: false,
  skipTrailingSlashRedirect: true, // Django API URLs end with a slash
  partialPrefetching: true,
  experimental: {
    // Uploads go through the /api proxy. Django allows 10 MB files; multipart adds overhead, and
    // Next silently truncates bodies above this limit once a proxy.ts exists (Phase 6).
    proxyClientMaxBodySize: "12mb",
    // Every signed-in page sits under a layout that checks the session with Django on each request
    // (on purpose, see app/(app)/layout.tsx), so automatic "instant navigation" checks flag them all.
    // Validate only segments that declare `instant` themselves (the session layouts say `false`).
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Security headers for every page (API responses carry Django's own). The previews' iframes show
  // same-origin blob URLs, so framing by other sites is refused without blocking them; the microphone
  // stays allowed for the case wizard's dictation.
  async headers() {
    return [
      {
        source: "/((?!api/).*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
          },
        ],
      },
    ];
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
