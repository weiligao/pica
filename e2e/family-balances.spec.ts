import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. No other test changes these two accounts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to what two people gave each other, and from there to each transfer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Geld zwischen Familienmitgliedern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Geld zwischen Familienmitgliedern");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna und Beat" }) });
  const row = (name: string) => section.locator("dl > div").filter({ hasText: new RegExp(`^${name}`) });
  // Each with the rate of its day.
  await expect(row("Von Anna an Beat")).toContainText("CHF 188.00aus EUR 200.00");
  await expect(row("Von Beat an Anna")).toContainText("CHF 75.20aus EUR 80.00");
  await expect(row("Unterschied: mehr von Anna an Beat")).toContainText("CHF 112.80aus EUR 120.00");

  const transfers = section.getByRole("listitem");
  await expect(transfers).toHaveText([/Von Beat an Anna.*20\. November 2026/, /Von Anna an Beat.*10\. November 2026/]);
  await transfers.last().getByRole("link").click();
  const paid = page.getByRole("listitem").filter({ hasText: "Für die Ferien" });
  await expect(paid).toContainText(/Übertrag auf .+ ·· 6420/);
});
