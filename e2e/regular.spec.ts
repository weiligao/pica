import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up figures are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to regular income and fixed costs, each leading to its statement", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Recurring");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recurring");
  const sum = (name: string | RegExp) => page.getByRole("main").locator("dl > div").filter({ hasText: name });
  await expect(sum("Recurring income")).toContainText("CHF 7'650.50");
  await expect(sum(/^Fixed costs/)).toContainText("CHF -183.33");
  await expect(sum("Left after these fixed costs")).toContainText("CHF 7'467.17");

  const loans = page.getByRole("listitem").filter({ hasText: "Mortgage" });
  await expect(loans).toHaveText([
    "Mortgage ·· 8888: CHF 1'562.50, 1 October – 31 December 2026",
    "Mortgage ·· 8899: CHF 728.35, 1 October – 31 December 2026",
  ]);

  // The highest first.
  const rows = page.getByRole("main").getByRole("listitem").filter({ hasText: "Last on" });
  await expect(rows).toHaveText([
    /^Beispiel .*CHF 5'250\.50$/,
    /^Petra Beispiel .*CHF 2'400\.00$/,
    /^Hausverwaltung Muster .*CHF -183\.33$/,
  ]);
  await expect(rows.first()).toContainText("Every month, since November 2025");
  await expect(rows.first()).toContainText("Last on 25 November 2026");
  await expect(rows.nth(1)).toContainText("Every month, since December 2025");
  await expect(rows.last()).toContainText("CHF -550.00 every three months, since November 2025 or earlier");
  await rows.first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1–30 November 2026");
});
