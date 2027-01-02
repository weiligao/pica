import type { NextConfig } from "next";
import { version } from "./package.json";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES } from "./src/lib/i18n/locale";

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

/** The folders of src/app/[lang]/ (src/app/pages.test.ts compares them): a page that isn't here answers 404. */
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
  "changes",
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

const LANG = `(?<lang>${LOCALES.join("|")})`;

/** Which language somebody gets: the one they chose, or else their browser's first one, or else the default. */
const LANGUAGE_RULES: { lang: string; has?: { type: "cookie" | "header"; key: string; value: string }[] }[] = [
  { lang: ":lang", has: [{ type: "cookie", key: LOCALE_COOKIE, value: LANG }] },
  { lang: ":lang", has: [{ type: "header", key: "accept-language", value: `${LANG}.*` }] },
  { lang: DEFAULT_LOCALE },
];

const nextConfig: NextConfig = {
  // Don't generate AGENTS.md in the repo root on `next dev`.
  agentRules: false,
  experimental: {
    // Don't add upgrade instructions to AGENTS.md on `next dev`: Dependabot proposes upgrades.
    agentUpgrade: false,
  },
  outputFileTracingIncludes: {
    "/api/import/files": PDF_READER,
    "/api/import/open": PDF_READER,
    "/api/import/upload": PDF_READER,
  },
  // Shown in the footer next to the release notes link.
  env: {
    NEXT_PUBLIC_APP_VERSION: `v${version}`,
  },
  // The pages are in src/app/[lang]/, but no address names the language: "/legal" is served by "/en/legal", for example,
  // and a visible "/en/…" leads to "/…". Redirects only look at the address asked for, never at a rewritten one, so the
  // two don't loop.
  async redirects() {
    const lang = `/:lang(${LOCALES.join("|")})`;
    return [
      { source: lang, destination: "/", permanent: true },
      { source: `${lang}/:path+`, destination: "/:path+", permanent: true },
    ];
  },
  async rewrites() {
    const page = `/:page(${PAGES.join("|")})`;
    return LANGUAGE_RULES.flatMap(({ lang, ...rule }) => [
      { source: "/", destination: `/${lang}`, ...rule },
      // Not one rule with ":path*": without a path it leads to "/de/legal/", where Vercel doesn't find a clicked link's page.
      { source: page, destination: `/${lang}/:page`, ...rule },
      { source: `${page}/:path+`, destination: `/${lang}/:page/:path+`, ...rule },
    ]);
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
