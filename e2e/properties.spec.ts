import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up properties are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to the properties, and one shows each person's part", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Immobilien" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immobilien");
  await expect(page.getByRole("link", { name: /Wohnung in den Bergen/ })).toContainText("Noch kein Wert");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wohnung am See");
  await expect(page.getByText("Musterweg 1, 8000 Musterstadt")).toBeVisible();
  const item = (text: string) => page.getByRole("listitem").filter({ hasText: text });
  await expect(page.getByRole("definition").filter({ hasText: "CHF 450'000.00" })).toBeVisible();
  await expect(page.getByRole("link", { name: /·· 8888/ })).toContainText("Für diese Immobilie: CHF -450'000.00");
  await expect(item("Anna").first()).toContainText(/50 %.*CHF 225'000\.00/);
  await expect(item("15. Oktober 2025")).toContainText(/Schätzung der Bank.*CHF 900'000\.00/);
});

test("a property is added, gets a value and is deleted", async ({ page }, { project }) => {
  const name = `Parkplatz ${project.name}`;
  await page.goto("/properties");
  await page.getByText("Immobilie hinzufügen").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("combobox", { name: "Art" }).selectOption("Tiefgaragenplatz");
  await page.getByLabel("Adresse (freiwillig)").fill("Musterweg 2");
  await page.getByLabel("Gehört euch seit").fill("2020-03-01");
  // All of it somebody else's, so that the family's totals in other tests stay the same.
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person ausserhalb der Familie");
  await page.getByRole("textbox", { name: "Name der Person" }).fill(`Frieda ${project.name}`);
  const share = page.getByRole("textbox", { name: "Anteil" });
  await share.fill("50 %");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Alle Anteile zusammen müssen 100 % ergeben.")).toBeVisible();
  await share.fill("1/1");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByText("Tiefgaragenplatz · Schweiz")).toContainText("Musterweg 2");
  await expect(page.getByText("Trage einen Wert ein.", { exact: false })).toBeVisible();
  await page.getByLabel("Wert in CHF").fill("650'000");
  await page.getByRole("button", { name: "Speichern" }).nth(1).click();
  await expect(page.getByRole("definition")).toHaveText("CHF 650'000.00");
  await expect(page.getByRole("listitem").filter({ hasText: "Frieda" })).toContainText("Nicht in der Familie");

  await page.getByRole("button", { name: "Immobilie löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immobilien");
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});
