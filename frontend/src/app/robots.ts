import type { MetadataRoute } from "next";

/** /robots.txt: the public pages (landing, about, login, sign-up) may be indexed; the signed-in areas,
 * the API and prescription checks may not (audit D07). The pages themselves also say noindex. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/doctor",
        "/reception",
        "/portal",
        "/profile",
        "/change-password",
        "/verify",
        "/api",
        "/ui",
      ],
    },
  };
}
