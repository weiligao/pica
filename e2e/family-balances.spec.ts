import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. No other test changes these amounts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to what two people transferred to each other, and from there to each transfer", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Geld zwischen Familienmitgliedern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Geld zwischen Familienmitgliedern");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna und Beat" }) });
  const row = (name: string) => section.locator("dl > div").filter({ hasText: new RegExp(`^${name}`) });
  await expect(page.getByText("Aus euren Auszügen: 1. November 2025 – 30. November 2026.")).toBeVisible();
  // Each with the rate of its day.
  await expect(row("Von Anna an Beat")).toContainText("CHF 188.00aus EUR 200.00");
  await expect(row("Von Beat an Anna")).toContainText("CHF 75.20aus EUR 80.00");
  await expect(row("Unterschied: mehr von Anna an Beat")).toContainText("CHF 112.80aus EUR 120.00");

  const transfers = section.getByRole("listitem");
  await expect(transfers).toHaveCount(2);
  await transfers.filter({ hasText: "Für die Ferien" }).getByRole("link").click();
  const paid = page.getByRole("listitem").filter({ hasText: "Für die Ferien" });
  await expect(paid).toContainText(/Übertrag auf .+ ·· 6420/);
});

test("shares of rents, costs and interest count on request", async ({ page }) => {
  await page.goto("/family-balances");
  const unassigned = page.getByRole("listitem").filter({ hasText: "noch keiner Immobilie zugeordnet" });
  await expect(unassigned).toHaveCount(0);
  await page.getByText("Auch Miete, Kosten und Zins", { exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "wurde nicht überwiesen" })).toBeVisible();
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna und Beat" }) });
  const row = (name: string) => section.locator("dl > div").filter({ hasText: new RegExp(`^${name}`) });
  await expect(row("Von Anna an Beat")).toContainText("CHF 1'013.00");
  await expect(row("Von Beat an Anna")).toContainText("CHF 4'875.20");
  await expect(row("Unterschied: mehr von Beat an Anna")).toContainText("CHF 3'862.20");
  await expect(page.getByRole("region", { name: "Überträge und Anteile zusammen, in CHF" })).toBeVisible();

  const entries = section.getByRole("listitem");
  await expect(entries).toHaveCount(9);
  await expect(entries.filter({ hasText: "Anna hat für Beat erhalten" }).first()).toContainText(
    "Miete, Teil von 2'400.00 · Wohnung am See · Parkplatz am See",
  );
  await expect(entries.filter({ hasText: "Anna hat für Beat bezahlt" }).first()).toContainText("Kosten, Teil von");
  const interest = page.getByRole("listitem").filter({ hasText: "Beat hat für Cora bezahlt" });
  await expect(interest).toContainText("Hypothekarzins, Teil von 90.00 · Wohnung in den Bergen");

  // In 2025, there are only a rent and a bill.
  const years = page.getByRole("group", { name: "Jahr" });
  await years.getByText("2025", { exact: true }).click();
  await expect(page.getByText("Aus euren Auszügen: 1. November – 31. Dezember 2025.")).toBeVisible();
  await expect(entries).toHaveCount(2);
  await expect(row("Von Beat an Anna")).toContainText("CHF 1'200.00");
  await expect(page.getByRole("heading", { name: "Nicht mitgezählt" })).toHaveCount(0);
  await years.getByText("Alle", { exact: true }).click();
  await page.getByText("Nur Überträge", { exact: true }).click();
  await expect(entries).toHaveCount(2);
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
  await expect(chart.getByText("47", { exact: true })).toBeVisible();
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
