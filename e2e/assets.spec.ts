import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to how the assets are spread, with debts apart", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Verteilung des Vermögens" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verteilung des Vermögens");
  const main = page.getByRole("main");
  for (const sum of ["CHF 1'178'435.30", "CHF -500'184.00", "CHF 678'251.30"]) {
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
  // Other tests change whose the accounts are, so the amounts differ.
  await expect(section("Guthaben nach Person")).toContainText(/Beat.*\d %/);
  const euro = section("Guthaben nach Währung");
  await expect(euro).toContainText("CHF 1'900.00aus EUR 2'000.00");
  await expect(main.getByRole("listitem").filter({ hasText: "CHF -184.00" }).first()).toContainText("Kreditkarte");
});

test("every chart can be seen for one person", async ({ page }) => {
  await page.goto("/assets");
  const main = page.getByRole("main");
  const section = (name: string) => main.locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(section("Guthaben nach Person")).toBeVisible();
  // Of Beat's accounts, no test changes the two for pensions.
  await main.getByRole("group", { name: "Person" }).getByText("Beat", { exact: true }).click();
  await expect(main.getByRole("heading", { level: 2, name: "Beat" })).toBeVisible();
  await expect(section("Guthaben nach Person")).toHaveCount(0);
  await expect(section("Guthaben nach Anlage")).toContainText("CHF 9'047.16");
  await expect(section("Guthaben nach Währung")).not.toContainText("Euro");
  await main.getByRole("group", { name: "Person" }).getByText("Alle", { exact: true }).click();
  await expect(section("Guthaben nach Währung")).toContainText("Euro");
});

test("the page says from when the balances are, without listing every account", async ({ page }) => {
  await page.goto("/assets");
  await page.getByRole("button", { name: "Alles zusammen" }).click();
  await expect(
    page.getByText(/der älteste ist vom 31\. Oktober 2026, der neuste vom 30\. November 2026/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /·· 1357/ })).toHaveCount(0);
});
