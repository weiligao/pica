import type { NextConfig } from "next";
import { version } from "./package.json";

const isDev = process.env.NODE_ENV === "development";
const isProduction = process.env.VERCEL_ENV === "production";

// Content-Security-Policy for the Next.js App Router (no nonces).
// 'unsafe-inline' on script-src/style-src is required by the App Router's inline
// hydration scripts and Tailwind's runtime styles. 'unsafe-eval' is development only.
// The Vercel preview toolbar needs vercel.live outside production.
const VERCEL_PREVIEW_HOSTS = "https://vercel.live https://vercel.com";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? ` 'unsafe-eval'` : ""}${!isProduction ? ` ${VERCEL_PREVIEW_HOSTS}` : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data:",
  `connect-src 'self'${!isProduction ? ` ${VERCEL_PREVIEW_HOSTS}` : ""}`,
  `frame-src ${!isProduction ? "https://vercel.live" : "'none'"}`,
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // default-src doesn't cover where forms submit.
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Referrer-Policy", value: "no-referrer" },
  // An installation is private: no search engine lists it.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** The folders of src/app/[lang]/ (src/app/pages.test.ts compares them): a page that isn't here answers 404 in German. */
const PAGES = [
  "privacy",
  "legal",
  "login",
  "setup",
  "join",
  "recover",
  "settings",
  "profile",
  "properties",
  "group",
  "accounts",
  "assets",
  "payments",
  "documents",
  "family-balances",
  "retirement",
  "taxes",
  "company-expenses",
  "regular",
  "check",
  "deadlines",
  "import",
];

// The PDF reader is a program of its own, so the build doesn't see what it needs.
const PDF_READER = [
  "./src/server/import/pdf-reader.mts",
  "./node_modules/pdfjs-dist/package.json",
  "./node_modules/pdfjs-dist/legacy/build/pdf.mjs",
  "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  "./node_modules/pdfjs-dist/cmaps/**",
  "./node_modules/pdfjs-dist/standard_fonts/**",
];

const nextConfig: NextConfig = {
  // Don't generate AGENTS.md in the repo root on `next dev`.
  agentRules: false,
  experimental: {
    // Don't add upgrade instructions to AGENTS.md on `next dev`: Dependabot proposes upgrades.
    agentUpgrade: false,
  },
  outputFileTracingIncludes: {
    "/api/import/open": PDF_READER,
    "/api/import/upload": PDF_READER,
  },
  // Shown in the footer next to the release notes link.
  env: {
    NEXT_PUBLIC_APP_VERSION: `v${version}`,
  },
  // The pages are in src/app/[lang]/. German ones have no language in the address: "/legal" is
  // served by "/de/legal", and a visible "/de/…" leads to "/…". Redirects only look at the
  // address asked for, never at a rewritten one, so the two don't loop.
  async redirects() {
    return [
      { source: "/de", destination: "/", permanent: true },
      { source: "/de/:path*", destination: "/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/", destination: "/de" },
      // Not one rule with ":path*": without a path it leads to "/de/legal/", where Vercel doesn't find a clicked link's page.
      { source: `/:page(${PAGES.join("|")})`, destination: "/de/:page" },
      { source: `/:page(${PAGES.join("|")})/:path+`, destination: "/de/:page/:path+" },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
