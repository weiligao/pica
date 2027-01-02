import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up figures are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to how the assets are spread, with debts apart", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Verteilung");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verteilung");
  const main = page.getByRole("main");
  for (const sum of ["CHF 1'178'435.30", "CHF -500'184.00"]) {
    await expect(main.getByText(sum, { exact: true }).first()).toBeVisible();
  }
  const section = (name: string) => main.locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(section("Hypotheken, nicht mitgezählt")).toContainText("CHF -300'000.00");
  await expect(section("Schulden")).toContainText(/Hypothek.*·· 8888.*CHF -500'000\.00.*Anna, Beat/);
  const invested = section("Guthaben nach Anlage");
  await expect(invested).toContainText("Geld auf Konten");
  await expect(invested).toContainText(/Eigene Immobilien.*85 %.*CHF 1'000'000\.00/);
  await expect(invested).toContainText(/Pensionskasse.*7 %/);
  await expect(invested).toContainText(/Lebensversicherung.*1 %/);
  await expect(invested).not.toContainText("Hypothek");
  // What the Säule 3a holds counts too, which no test changes.
  await expect(invested).toContainText(/Immobilien.*Unter 1 %.*CHF 1'051\.05/);
  // The total, and each person's, are only on the overview.
  await expect(main.getByText("CHF 678'251.30")).toHaveCount(0);
  const euro = section("Guthaben nach Währung");
  await expect(euro).toContainText("CHF 1'900.00aus EUR 2'000.00");
  await expect(main.getByRole("listitem").filter({ hasText: "CHF -184.00" }).first()).toContainText("Kreditkarte");
});

test("every chart can be seen for one person", async ({ page }) => {
  await page.goto("/assets");
  const main = page.getByRole("main");
  const section = (name: string) => main.locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(section("Guthaben nach Währung")).toContainText("Euro");
  // Of Beat's accounts, no test changes the two for pensions.
  await main.getByRole("group", { name: "Person" }).getByText("Beat", { exact: true }).click();
  await expect(section("Guthaben nach Anlage")).toContainText("CHF 9'047.16");
  await expect(section("Guthaben nach Währung")).not.toContainText("Euro");
  await main.getByRole("group", { name: "Person" }).getByText("Alle", { exact: true }).click();
  await expect(section("Guthaben nach Währung")).toContainText("Euro");
});

test("the page says from when the balances are, without listing every account", async ({ page }) => {
  await page.goto("/assets");
  await page.getByRole("button", { name: "Guthaben", exact: true }).click();
  await expect(
    page.getByText(/der älteste ist vom 31\. Oktober 2026, der neuste vom 30\. November 2026/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /·· 1357/ })).toHaveCount(0);
});

test("all securities are ranked by their return, with what is realized and what isn't", async ({ page }) => {
  await page.goto("/assets");
  const ranking = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Beste und schlechteste Anlagen" }) });
  const rows = ranking.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Musterfonds Aktien Welt");
  await expect(rows.last()).toContainText("Sample ETF North America");
  await rows.first().locator("summary").click();
  await expect(rows.first()).toContainText("RealisiertCHF 780.00");
  await expect(rows.first()).toContainText("Nicht realisiertCHF 1'344.00");
  await ranking.getByLabel("Zeitraum").selectOption("2025");
  await expect(rows).toHaveCount(1);
  await rows
    .first()
    .getByRole("link", { name: /Depot ansehen/ })
    .click();
  await expect(page.getByRole("heading", { name: "Rendite und Kosten" })).toBeVisible();
});

test("kinds of assets are compared for a year, with what is left out", async ({ page }) => {
  await page.goto("/assets");
  const comparison = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Anlagearten im Vergleich" }) });
  await expect(comparison.getByLabel("Zeitraum")).toHaveValue("2026");
  const rows = comparison.getByRole("listitem");
  await expect(rows.filter({ hasText: "Pensionskasse" })).toContainText("1.33 %");
  await comparison.getByText(/^Nicht mitgerechnet/).click();
  await expect(rows.filter({ hasText: "Wohnung am See" })).toBeVisible();
  await comparison.getByLabel("Zeitraum").selectOption("2025");
  await expect(rows.filter({ hasText: "Wertschriftendepot" })).toBeVisible();
  // Its certificate of that year has no interest.
  await expect(rows.filter({ hasText: "Pensionskasse" })).not.toContainText("%");
});
