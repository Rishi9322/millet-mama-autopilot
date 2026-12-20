import type { NextConfig } from "next";

// Browser-side hardening. Scripts, styles, fonts, images and requests may only come from this site.
// ponytail: 'unsafe-inline' scripts because Next's hydration uses inline scripts on static pages;
// a nonce-based CSP would force every page to render per request. No third-party origins are allowed either way.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const security = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false, // don't advertise the framework
  productionBrowserSourceMaps: false, // never ship readable source to browsers
  async redirects() {
    return [{ source: "/insights", destination: "/analytics", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // the founder dashboard stays out of search engines (the brand site at /site is indexed)
      { source: "/((?!site|brand|robots.txt|sitemap.xml|llms.txt).*)", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  // lib/brand-image.ts reads the logo from disk to stamp it on every post image
  outputFileTracingIncludes: { "/**": ["./public/brand/logo.png"] },
  serverExternalPackages: ["@electric-sql/pglite"], // dev-only DB; must load its own WASM files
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
