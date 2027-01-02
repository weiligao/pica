import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up figures are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to how the assets are spread, with debts apart", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Allocation");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Allocation");
  const main = page.getByRole("main");
  for (const sum of ["CHF 1'178'435.30", "CHF -500'184.00"]) {
    await expect(main.getByText(sum, { exact: true }).first()).toBeVisible();
  }
  const section = (name: string) => main.locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(section("Mortgages, not counted")).toContainText("CHF -300'000.00");
  await expect(section("Debts")).toContainText(/Mortgage.*·· 8888.*CHF -500'000\.00.*Anna, Beat/);
  const invested = section("Assets by type of investment");
  await expect(invested).toContainText("Money in accounts");
  await expect(invested).toContainText(/Your own properties.*85%.*CHF 1'000'000\.00/);
  await expect(invested).toContainText(/Pension fund.*7%/);
  await expect(invested).toContainText(/Life insurance.*1%/);
  await expect(invested).not.toContainText("Mortgage");
  // What the Säule 3a holds counts too, which no test changes.
  await expect(invested).toContainText(/Real estate funds.*Less than 1%.*CHF 1'051\.05/);
  // The total, and each person's, are only on the overview.
  await expect(main.getByText("CHF 678'251.30")).toHaveCount(0);
  const euro = section("Assets by currency");
  await expect(euro).toContainText("CHF 1'900.00from EUR 2'000.00");
  await expect(main.getByRole("listitem").filter({ hasText: "CHF -184.00" }).first()).toContainText("Credit card");
});

test("every chart can be seen for one person", async ({ page }) => {
  await page.goto("/assets");
  const main = page.getByRole("main");
  const section = (name: string) => main.locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(section("Assets by currency")).toContainText("Euro");
  // Of Beat's accounts, no test changes the two for pensions.
  await main.getByRole("group", { name: "Person" }).getByText("Beat", { exact: true }).click();
  await expect(section("Assets by type of investment")).toContainText("CHF 9'047.16");
  await expect(section("Assets by currency")).not.toContainText("Euro");
  await main.getByRole("group", { name: "Person" }).getByText("Everybody", { exact: true }).click();
  await expect(section("Assets by currency")).toContainText("Euro");
});

test("the page says from when the balances are, without listing every account", async ({ page }) => {
  await page.goto("/assets");
  await page.getByRole("button", { name: "Assets", exact: true }).click();
  await expect(page.getByText(/the oldest is of 31 October 2026, the latest of 30 November 2026/)).toBeVisible();
  await expect(page.getByRole("link", { name: /·· 1357/ })).toHaveCount(0);
});
