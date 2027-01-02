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
  await page.getByRole("link", { name: "Zahlungen", exact: true }).and(page.locator("main a")).click();
  await expect(page).toHaveURL("/payments");
  await expect(page.getByRole("searchbox")).toHaveValue("Laden an der Ecke");
});

test("each step back leads to the page before, and never in a circle", async ({ page }) => {
  const main = page.getByRole("main");
  await page.goto("/");
  await openFromMenu(page, "Immobilien");
  await main.getByRole("link", { name: /Wohnung am See/ }).click();
  await main.getByRole("link", { name: /·· 8888/ }).click();
  await expect(page).toHaveURL(/\/accounts\//);
  await main.getByRole("link", { name: "Immobilie", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wohnung am See");
  await main.getByRole("link", { name: "Alle Immobilien" }).click();
  await expect(page).toHaveURL("/properties");
  // A page of the menu has no way back, unless somebody comes from a single account or property.
  await expect(main.getByRole("link", { name: "Übersicht" })).toHaveCount(0);
});

test("the rules for hints lead back to where they were opened", async ({ page }) => {
  const main = page.getByRole("main");
  for (const [path, name] of [
    ["/check", "Prüfen"],
    ["/settings", "Einstellungen"],
  ] as const) {
    await page.goto(path);
    await main.locator('a[href="/check/rules"]').click();
    await main.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(path);
  }
});

test("without a page before, the way back leads to the list", async ({ page }) => {
  await page.goto("/accounts");
  const account = await page.getByRole("link", { name: /·· 1234/ }).getAttribute("href");
  await page.goto("about:blank");
  await page.goto(account ?? "");
  await page.getByRole("link", { name: "Alle Konten" }).click();
  await expect(page).toHaveURL("/accounts");
});

test("the payments of an account lead back to it", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await page.getByRole("link", { name: "Zahlungen dieses Kontos" }).click();
  await expect(page).toHaveURL("/payments");
  await page.getByRole("main").getByRole("link", { name: "Konto", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Auszüge" })).toBeVisible();
});
