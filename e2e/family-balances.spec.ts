import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up figures are in scripts/sample-figures.ts. No other test changes these amounts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to what two people transferred to each other, and from there to each transfer", async ({
  page,
}) => {
  await page.goto("/");
  await openFromMenu(page, "Within the family");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Within the family");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna and Beat" }) });
  const row = (name: string) => section.locator("dl > div").filter({ hasText: new RegExp(`^${name}`) });
  await expect(page.getByText("From your statements: 1 November 2025 – 30 November 2026.")).toBeVisible();
  // Each with the rate of its day.
  await expect(row("From Anna to Beat")).toContainText("CHF 188.00from EUR 200.00");
  await expect(row("From Beat to Anna")).toContainText("CHF 75.20from EUR 80.00");
  await expect(row("Difference: more from Anna to Beat")).toContainText("CHF 112.80from EUR 120.00");

  const transfers = section.getByRole("listitem");
  await expect(transfers).toHaveCount(2);
  await transfers.filter({ hasText: "Für die Ferien" }).getByRole("link").click();
  const paid = page.getByRole("listitem").filter({ hasText: "Für die Ferien" });
  await expect(paid).toContainText(/Transfer to .+ ·· 6420/);
});

test("shares of rents, costs and interest count on request", async ({ page }) => {
  await page.goto("/family-balances");
  const unassigned = page.getByRole("listitem").filter({ hasText: "assigned to a property yet" });
  await expect(unassigned).toHaveCount(0);
  await page.getByText("Also rent, costs and interest", { exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "wasn't transferred" })).toBeVisible();
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna and Beat" }) });
  const row = (name: string) => section.locator("dl > div").filter({ hasText: new RegExp(`^${name}`) });
  await expect(row("From Anna to Beat")).toContainText("CHF 1'013.00");
  await expect(row("From Beat to Anna")).toContainText("CHF 4'875.20");
  await expect(row("Difference: more from Beat to Anna")).toContainText("CHF 3'862.20");
  await expect(page.getByRole("region", { name: "Transfers and shares together, in CHF" })).toBeVisible();

  const entries = section.getByRole("listitem");
  await expect(entries).toHaveCount(9);
  await expect(entries.filter({ hasText: "Anna received for Beat" }).first()).toContainText(
    "Rent, part of 2'400.00 · Wohnung am See · Parkplatz am See",
  );
  await expect(entries.filter({ hasText: "Anna paid for Beat" }).first()).toContainText("Costs, part of");
  const interest = page.getByRole("listitem").filter({ hasText: "Beat paid for Cora" });
  await expect(interest).toContainText("Mortgage interest, part of 90.00 · Wohnung in den Bergen");

  // In 2025, there are only a rent and a bill.
  const years = page.getByRole("combobox", { name: "Period" });
  await years.selectOption("2025");
  await expect(page.getByText("From your statements: 1 November – 31 December 2025.")).toBeVisible();
  await expect(entries).toHaveCount(2);
  await expect(row("From Beat to Anna")).toContainText("CHF 1'200.00");
  await expect(page.getByRole("heading", { name: "Not counted" })).toHaveCount(0);
  await years.selectOption("Whole period");
  await page.getByText("Only transfers", { exact: true }).click();
  await expect(entries).toHaveCount(2);
});

test("a chart shows the flows between three people, and highlights one", async ({ page }) => {
  await page.goto("/family-balances");
  const region = page.getByRole("region", { name: "Who transferred how much to whom, in CHF" });
  const chart = region.getByRole("img");
  const faded = chart.locator(".opacity-20");
  await expect(chart.locator("polygon")).toHaveCount(5);
  await expect(chart.getByText("188", { exact: true })).toBeVisible();
  await expect(faded).toHaveCount(0);
  await region.getByText("Cora", { exact: true }).first().click();
  await expect(faded).toHaveCount(2);
  await expect(chart.getByText("188", { exact: true })).toHaveCount(0);
  await expect(chart.getByText("47", { exact: true })).toBeVisible();
  await region.getByText("Everybody", { exact: true }).click();
  await expect(faded).toHaveCount(0);
});

test("some people are combined, in the chart and in the amounts", async ({ page }) => {
  await page.goto("/family-balances");
  const combine = page.getByRole("group", { name: "Combine people" });
  await combine.getByText("Beat", { exact: true }).click();
  await expect(page.getByText("Choose at least one more person.")).toBeVisible();
  await combine.getByText("Cora", { exact: true }).click();
  const headings = page.getByRole("heading", { level: 2 });
  await expect(headings.filter({ hasText: " and " })).toHaveText(["Anna and Beat + Cora"]);
  await expect(page.getByRole("img", { name: /^Chart/ }).locator("polygon")).toHaveCount(2);
  const row = (name: string) => page.locator("dl > div").filter({ hasText: name }).first();
  await expect(row("From Anna to Beat + Cora")).toContainText("CHF 329.00from EUR 350.00");
  await expect(row("From Beat + Cora to Anna")).toContainText("CHF 122.20from EUR 130.00");
  // Each transfer still says who it was.
  await expect(page.getByRole("listitem").filter({ hasText: "Geschenk" })).toContainText("From Anna to Cora");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
  await combine.getByText("Nobody").click();
  await expect(headings.filter({ hasText: " and " })).toHaveCount(3);
});
