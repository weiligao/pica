import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up plan is in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the menu leads to the forecast, and one person's shows where the money comes from", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Retirement");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Retirement");
  await expect(page.getByText("Cautious 3%, optimistic 7%")).toBeVisible();
  await page.getByRole("group", { name: "Person" }).getByText("Anna").click();
  await expect(page.getByRole("heading", { name: "Possible per month" })).toBeVisible();
  const row = (text: string) => page.locator("dl > div").filter({ hasText: text });
  await expect(row("AHV pension")).toContainText(/From age 65.*CHF 2'383 per month/);
  const chart = page.getByRole("region", { name: "Savings over time" });
  await chart.getByRole("radio", { name: /^At 70/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(chart.getByText(/^At 71: CHF/).last()).toBeVisible();
});

test("somebody's plan is typed in and deleted again", async ({ page }, { project }) => {
  // Each project has a person of its own, as both use the same family.
  const name = project.name === "desktop" ? "Beat" : "Cora";
  await page.goto("/retirement");
  await page.getByRole("group", { name: "Person" }).getByText(name).click();
  await page.getByLabel("Year of birth").fill("1950");
  await page.getByLabel("The money should last until the age of").fill("70");
  const spending = page.getByRole("textbox", { name: "Expenses after retirement, in CHF" });
  await expect(page.getByLabel(/^German state pension from age/)).toHaveCount(0);
  const german = page.getByRole("textbox", { name: "German state pension in EUR" });
  await german.fill("100");
  await page.getByLabel(/^German state pension from age/).fill("63");
  await german.fill("");
  await page.getByRole("textbox", { name: /^Of this, health insurance premium/ }).fill("400");
  await spending.fill("viel");
  // Who is retired is asked for a pension instead of what they save.
  await expect(page.getByRole("textbox", { name: "Savings until retirement, in CHF" })).toHaveCount(0);
  await page.getByRole("textbox", { name: /already paid, in CHF$/ }).fill("1500");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("These ages don't fit together", { exact: false })).toBeVisible();
  await page.getByLabel("The money should last until the age of").fill("95");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Enter amounts with digits only", { exact: false })).toBeVisible();
  await spending.fill("90'000");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText(/the money runs out at the age of \d+/)).toBeVisible();
  await expect(page.locator("dl > div").filter({ hasText: "Pension that is already paid" })).toBeVisible();
  await expect(page.getByText("No state pension is entered", { exact: false })).toBeVisible();

  await page.getByText(`Details of ${name}`, { exact: true }).click();
  await page.getByRole("button", { name: "Delete details" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: "Possible per month" })).toHaveCount(0);
});

test("a pension fund's capital can be chosen instead of its pension", async ({ page }, { project }) => {
  // Both projects use the same family.
  test.skip(project.name !== "desktop");
  await page.goto("/retirement");
  await page.getByRole("group", { name: "Person" }).getByText("Anna").click();
  const fund = page.locator("dl > div").filter({ hasText: "Pension fund" });
  const choose = async (from: string, to: string) => {
    await fund.getByRole("button", { name: new RegExp(`^${from}: Change the payout`) }).click();
    await fund.getByLabel("Payout at retirement").selectOption(to);
    await fund.getByRole("button", { name: "Save" }).click();
    await expect(fund.getByText("Saved.")).toBeVisible();
  };
  await choose("As a pension", "As a lump sum");
  await expect(fund).toContainText("Once at age 65, before taxes");
  await page.reload();
  await page.getByRole("group", { name: "Person" }).getByText("Anna").click();
  await choose("As a lump sum", "As a pension");
  await expect(fund).toContainText("From age 65");
});
