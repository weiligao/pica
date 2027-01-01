import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

/** Which pages the links on a page load ahead. */
async function loadedAhead(page: Page, path: string): Promise<string[]> {
  const paths: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-router-prefetch"]) {
      paths.push(new URL(request.url()).pathname);
    }
  });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  return paths;
}

// On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
test("the header doesn't load the home page ahead", async ({ page }) => {
  const paths = await loadedAhead(page, "/login");
  expect(paths).toContain("/privacy");
  expect(paths).not.toContain("/");
});

test.describe("signed in", () => {
  test.use({ baseURL: FAMILY_URL, storageState: ANNA });

  test("the menu doesn't load the home page ahead", async ({ page }) => {
    const paths = await loadedAhead(page, "/accounts");
    expect(paths).toContain("/payments");
    expect(paths).not.toContain("/");
  });
});
