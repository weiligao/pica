import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. Which years are shown depends on today.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("a person's return says what is there, what is missing and which papers it takes", async ({ page }) => {
  await page.goto("/taxes");
  await expect(page.getByRole("heading", { name: "Tax return in Switzerland" })).toBeVisible();
  await expect(page.getByText(/^Residence: Switzerland, canton of Bern/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tax return in Germany" })).toHaveCount(0);
  await page.getByText("Documents you need").click();
  await expect(
    page.getByText("Musterbank: Steuerauszug (tax statement) or certificate of interest and balance"),
  ).toBeVisible();

  await page.getByRole("group", { name: "Person" }).getByText("Beat").click();
  const abroad = page.getByRole("heading", { name: "Tax return in Germany" });
  await expect(abroad).toBeVisible();
  await expect(page.getByText(/^No residence in Germany/)).toBeVisible();
  await page.getByRole("group", { name: "Tax year" }).getByRole("radio").nth(1).check({ force: true });
  await expect(abroad).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a residency is typed in and deleted again", async ({ page }, { project }) => {
  // Both projects use the same family.
  test.skip(project.name !== "desktop");
  await page.goto("/taxes");
  await page.getByRole("group", { name: "Person" }).getByText("Cora").click();
  await expect(page.getByText(/^The residence is missing for/)).toBeVisible();
  await page.getByLabel("Residence since").fill("2020-01-01");
  await page.getByLabel("Canton").selectOption("Lucerne");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByText(/^Residence: Switzerland, canton of Lucerne/)).toBeVisible();
  await page.getByRole("button", { name: /^Delete residence since / }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText(/^The residence is missing for/)).toBeVisible();
});
