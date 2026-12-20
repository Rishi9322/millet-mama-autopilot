import type { MetadataRoute } from "next";

// Only the brand site is public. "/$" blocks the dashboard home without blocking /site.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/site", "/brand/", "/llms.txt"],
      disallow: ["/$", "/create", "/queue", "/history", "/analytics", "/team", "/api/"],
    },
    sitemap: "https://millet.rishi-poddar.site/sitemap.xml",
  };
}
