import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. Which years are shown depends on today.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("a person's return says what is there, what is missing and which papers it takes", async ({ page }) => {
  await page.goto("/taxes");
  await expect(page.getByRole("heading", { name: "Steuererklärung in der Schweiz" })).toBeVisible();
  await expect(page.getByText(/^Wohnsitz: Schweiz, Kanton Bern/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Steuererklärung in Deutschland" })).toHaveCount(0);
  await page.getByText("Diese Unterlagen braucht es").click();
  await expect(page.getByText("Musterbank: Steuerauszug oder Zins- und Saldoausweis")).toBeVisible();

  await page.getByRole("group", { name: "Person" }).getByText("Beat").click();
  const abroad = page.getByRole("heading", { name: "Steuererklärung in Deutschland" });
  await expect(abroad).toBeVisible();
  await expect(page.getByText(/^Kein Wohnsitz in Deutschland/)).toBeVisible();
  await page.getByRole("group", { name: "Steuerjahr" }).getByRole("radio").nth(1).check({ force: true });
  await expect(abroad).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a residency is typed in and deleted again", async ({ page }, { project }) => {
  // Both projects use the same family.
  test.skip(project.name !== "desktop");
  await page.goto("/taxes");
  await page.getByRole("group", { name: "Person" }).getByText("Cora").click();
  await expect(page.getByText(/^Der Wohnsitz fehlt für/)).toBeVisible();
  await page.getByLabel("Wohnsitz seit").fill("2020-01-01");
  await page.getByLabel("Kanton").selectOption("Luzern");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await expect(page.getByText(/^Wohnsitz: Schweiz, Kanton Luzern/)).toBeVisible();
  await page.getByRole("button", { name: /^Wohnsitz seit .* löschen$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(/^Der Wohnsitz fehlt für/)).toBeVisible();
});
