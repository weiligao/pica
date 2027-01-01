import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL } from "./people";

// The made-up rates and accounts are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL });

test.describe("totals in one currency", () => {
  test.use({ storageState: ANNA });
  test("show the original amounts and the day of the rates, accessibly", async ({ page }) => {
    await page.goto("/");
    const main = page.getByRole("main");
    await expect(main.getByText("CHF 678'251.30")).toBeVisible();
    await expect(main.getByText("aus EUR 2'000.00").first()).toBeVisible();
    await main.getByRole("button", { name: "Alles zusammen" }).click();
    await expect(main.getByText(/Europäischen Zentralbank vom 30\. November 2026/)).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test.describe("the currency of totals", () => {
  test.use({ storageState: BEAT });
  test("is each person's choice", async ({ page }, { project }) => {
    test.skip(project.name !== "desktop", "Both would change the same person's");
    await page.goto("/profile");
    await page.getByRole("combobox", { name: "Währung für Summen" }).selectOption("EUR");
    await page.getByRole("button", { name: "Währung speichern" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Gespeichert." })).toBeInViewport();
    await page.goto("/");
    await page.getByRole("button", { name: "Alles zusammen" }).click();
    await expect(page.getByText(/In EUR umgerechnet/)).toBeVisible();
    // 30'000 + 12'010.25 + 10'100 + 12'500 francs, and 250'000 of the flat and its parking space, at 0.95 per euro.
    await expect(page.getByRole("definition").filter({ hasText: "EUR 331'168.68" })).toContainText("CHF 314'610.25");
  });
});
