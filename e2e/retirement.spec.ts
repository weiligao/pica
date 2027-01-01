import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up plan is in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to the forecast, and one person's shows where the money comes from", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Pensionierung" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pensionierung");
  await expect(page.getByText("5 % pro Jahr")).toBeVisible();
  await expect(page.getByText("Vorsichtig 3 %, optimistisch 7 %")).toBeVisible();
  await page.getByRole("group", { name: "Person" }).getByText("Anna").click();
  await expect(page.getByRole("heading", { name: "Möglich pro Monat" })).toBeVisible();
  const row = (text: string) => page.locator("dl > div").filter({ hasText: text });
  await expect(row("AHV-Rente")).toContainText(/Ab 65 Jahren.*CHF 2'383 pro Monat/);
  await expect(row("Pensionskasse")).toContainText("Ab 65 Jahren");
  const chart = page.getByRole("region", { name: "Erspartes im Verlauf" });
  await chart.getByRole("radio", { name: /^Mit 70 Jahren/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(chart.getByText(/^Mit 71 Jahren: CHF/).last()).toBeVisible();
});

test("somebody's plan is typed in and deleted again", async ({ page }, { project }) => {
  // Each project has a person of its own, as both use the same family.
  const name = project.name === "desktop" ? "Beat" : "Cora";
  await page.goto("/retirement");
  await page.getByRole("group", { name: "Person" }).getByText(name).click();
  await page.getByLabel("Geburtsjahr").fill("1950");
  await page.getByLabel("Das Geld soll reichen bis zum Alter").fill("70");
  const spending = page.getByRole("textbox", { name: "Ausgaben nach der Pensionierung, in CHF" });
  await spending.fill("viel");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("Diese Altersangaben passen nicht zusammen", { exact: false })).toBeVisible();
  await page.getByLabel("Das Geld soll reichen bis zum Alter").fill("95");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("Trage Beträge nur mit Ziffern ein", { exact: false })).toBeVisible();
  await spending.fill("90'000");
  await page.getByRole("textbox", { name: "Erspartes bis zur Pensionierung, in CHF" }).fill("0");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText(/reicht das Geld ab \d+ Jahren nicht mehr/)).toBeVisible();
  await expect(page.getByText("Es ist keine staatliche Rente eingetragen", { exact: false })).toBeVisible();

  await page.getByText(`Angaben zu ${name}`, { exact: true }).click();
  await page.getByRole("button", { name: "Angaben löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { name: "Möglich pro Monat" })).toHaveCount(0);
});
