import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the way back from a statement leads to the search it was opened from", async ({ page }) => {
  await page.goto("/payments");
  await page.getByRole("searchbox").fill("Laden an der Ecke");
  await page.getByRole("searchbox").press("Enter");
  const found = page.getByRole("main").getByRole("listitem").filter({ hasText: "Laden an der Ecke" });
  await found.first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("2026");
  // Also after loading the page again.
  await page.reload();
  await page.getByRole("link", { name: "Payments", exact: true }).and(page.locator("main a")).click();
  await expect(page).toHaveURL("/payments");
  await expect(page.getByRole("searchbox")).toHaveValue("Laden an der Ecke");
});

test("each step back leads to the page before, and never in a circle", async ({ page }) => {
  const main = page.getByRole("main");
  await page.goto("/");
  await openFromMenu(page, "Properties");
  await main.getByRole("link", { name: /Wohnung am See/ }).click();
  await main.getByRole("link", { name: /·· 8888/ }).click();
  await expect(page).toHaveURL(/\/accounts\//);
  await main.getByRole("link", { name: "Property", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wohnung am See");
  await main.getByRole("link", { name: "All properties" }).click();
  await expect(page).toHaveURL("/properties");
  // A page of the menu has no way back, unless somebody comes from a single account or property.
  await expect(main.getByRole("link", { name: "Overview" })).toHaveCount(0);
});

test("the rules for hints belong to what there is to check", async ({ page }) => {
  const main = page.getByRole("main");
  await page.goto("/check");
  await main.locator('a[href="/check/rules"]').click();
  await main.getByRole("link", { name: "To check", exact: true }).click();
  await expect(page).toHaveURL("/check");
});

test("without a page before, the way back leads to the list", async ({ page }) => {
  await page.goto("/accounts");
  const account = await page.getByRole("link", { name: /·· 1234/ }).getAttribute("href");
  await page.goto("about:blank");
  await page.goto(account ?? "");
  await page.getByRole("link", { name: "All accounts" }).click();
  await expect(page).toHaveURL("/accounts");
});

test("the payments of an account lead back to it", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await page.getByRole("link", { name: "Payments of this account" }).click();
  await expect(page).toHaveURL("/payments");
  await page.getByRole("main").getByRole("link", { name: "Account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Statements" })).toBeVisible();
});
