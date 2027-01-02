import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL } from "./people";

// The made-up rates and accounts are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL });

test.describe("totals in one currency", () => {
  test.use({ storageState: ANNA });
  test("show the day of the rates, and the original amounts only where the currencies are compared", async ({
    page,
  }) => {
    await page.goto("/");
    const main = page.getByRole("main");
    await expect(main.getByText("CHF 678'251.30")).toBeVisible();
    await expect(main.getByText("EUR")).toHaveCount(0);
    await main.getByRole("button", { name: "Total" }).click();
    await expect(main.getByText(/European Central Bank's exchange rates of 30 November 2026/)).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.goto("/assets");
    await expect(main.getByText("from EUR 2'000.00")).toBeVisible();
  });
});

test.describe("the currency of totals", () => {
  test.use({ storageState: BEAT });
  test("is each person's choice", async ({ page }, { project }) => {
    test.skip(project.name !== "desktop", "Both would change the same person's");
    await page.goto("/profile");
    await page.getByRole("combobox", { name: "Currency for totals" }).selectOption("EUR");
    await page.getByRole("button", { name: "Save currency" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeInViewport();
    await page.goto("/");
    await page.getByRole("button", { name: "Total" }).click();
    await expect(page.getByText(/Converted to EUR/)).toBeVisible();
    // 30'000 + 12'010.25 + 10'100 + 12'500 francs, and 250'000 of the flat and its parking space, at 0.95 per euro.
    await expect(page.getByRole("definition").filter({ hasText: "EUR 331'168.68" })).toBeVisible();
  });
});
