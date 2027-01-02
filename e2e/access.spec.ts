import { readdirSync } from "node:fs";
import { expect, test } from "./fixtures";

/** Everything else needs somebody signed in, the import's key or the cron job's secret. A new page or route is covered without adding it. */
const PUBLIC_PAGES = ["privacy", "legal", "login", "setup", "join", "recover"];
const PUBLIC_ROUTES = [
  "health",
  "auth/login/options",
  "auth/login/verify",
  "auth/register/options",
  "auth/register/verify",
];

const filesIn = (folder: string, name: string) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => file === name || file.endsWith(`/${name}`))
    .map((file) => file.slice(0, -name.length - 1))
    // The page for unknown addresses.
    .filter((path) => !path.startsWith("[..."));

const PAGES = filesIn("src/app/[lang]", "page.tsx");
const ROUTES = filesIn("src/app/api", "route.ts");

test("every page sends strangers to the sign-in", async ({ request }) => {
  const closed = PAGES.filter((page) => !PUBLIC_PAGES.includes(page));
  expect(closed).toEqual(expect.arrayContaining(["", "profile", "settings"]));
  for (const page of closed) {
    for (const cookie of ["", "__Host-session=made-up"]) {
      const response = await request.get(`/${page}`, { maxRedirects: 0, headers: { cookie } });
      expect(response.status(), page).toBe(307);
      expect(response.headers().location, page).toBe("/login");
    }
  }
});

test("every route refuses strangers", async ({ request, baseURL }) => {
  const closed = ROUTES.filter((route) => !PUBLIC_ROUTES.includes(route));
  expect(closed).toEqual(
    expect.arrayContaining([
      "invitations",
      "mcp/import",
      "import/files",
      "import/numbers",
      "import/upload",
      "cron/rates",
      "cron/instruments",
      "cron/price-indexes",
    ]),
  );
  for (const route of closed) {
    for (const method of ["GET", "POST", "DELETE", "PUT", "PATCH"]) {
      const response = await request.fetch(`/api/${route.replace(/\[.*?\]/, "x")}`, {
        method,
        // Each route from an address of its own, as all together are more changes than one may make in a minute.
        headers: { origin: baseURL ?? "", "x-forwarded-for": `test-${route}-${test.info().testId}` },
      });
      // 405: the route has no such method.
      expect([401, 405], `${method} ${route}`).toContain(response.status());
    }
  }
});
