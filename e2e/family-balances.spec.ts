import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. No other test changes the accounts in euros.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to what two people gave each other, and from there to each transfer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Geld zwischen Familienmitgliedern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Geld zwischen Familienmitgliedern");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna und Beat" }) });
  const row = (name: string) => section.locator("dl > div").filter({ hasText: new RegExp(`^${name}`) });
  await section.getByRole("button", { name: "Anna und Beat" }).click();
  await expect(page.getByRole("dialog")).toContainText("Alle Überträge seit dem 10. November 2026.");
  await page.keyboard.press("Escape");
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

test("a chart shows the flows between three people, and highlights one", async ({ page }) => {
  await page.goto("/family-balances");
  const region = page.getByRole("region", { name: "Wer wem wie viel überwiesen hat, in CHF" });
  const chart = region.getByRole("img");
  const faded = chart.locator(".opacity-20");
  await expect(chart.locator("polygon")).toHaveCount(5);
  await expect(chart.getByText("188", { exact: true })).toBeVisible();
  await expect(faded).toHaveCount(0);
  await region.getByText("Cora", { exact: true }).first().click();
  await expect(faded).toHaveCount(2);
  await expect(chart.getByText("188", { exact: true })).toHaveCount(0);
  await expect(chart.getByText("141", { exact: true })).toBeVisible();
  await region.getByText("Alle", { exact: true }).click();
  await expect(faded).toHaveCount(0);
});

test("some people are combined, in the chart and in the amounts", async ({ page }) => {
  await page.goto("/family-balances");
  const combine = page.getByRole("group", { name: "Personen zusammenfassen" });
  await combine.getByText("Beat", { exact: true }).click();
  await expect(page.getByText("Wähle noch mindestens eine Person.")).toBeVisible();
  await combine.getByText("Cora", { exact: true }).click();
  const headings = page.getByRole("heading", { level: 2 });
  await expect(headings.filter({ hasText: " und " })).toHaveText(["Anna und Beat + Cora"]);
  await expect(page.getByRole("img", { name: /Diagramm/ }).locator("polygon")).toHaveCount(2);
  const row = (name: string) => page.locator("dl > div").filter({ hasText: name }).first();
  await expect(row("Von Anna an Beat + Cora")).toContainText("CHF 329.00aus EUR 350.00");
  await expect(row("Von Beat + Cora an Anna")).toContainText("CHF 122.20aus EUR 130.00");
  // Each transfer still says who it was.
  await expect(page.getByRole("listitem").filter({ hasText: "Geschenk" })).toContainText("Von Anna an Cora");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
  await combine.getByText("Niemanden").click();
  await expect(headings.filter({ hasText: " und " })).toHaveCount(3);
});
