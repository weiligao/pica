import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("deadlines lead to what they come from, and say what to do on a click", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Deadlines");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Deadlines");
  const rows = page.getByRole("listitem");
  await expect(rows.filter({ hasText: "Last day for the Säule 3a" })).toContainText("Beat");
  await expect(rows.filter({ hasText: "Repayment by plan" })).toContainText("CHF 2'500.00");

  const rate = rows.filter({ hasText: "Fixed interest rate ends" });
  await rate.getByRole("button", { name: "Fixed interest rate ends" }).click();
  await expect(page.getByRole("dialog")).toContainText("by when you have to give notice");
  await page.keyboard.press("Escape");
  await rate.getByRole("link").click();
  await expect(page.getByText("Interest rate fixed until")).toBeVisible();
  await page.getByRole("link", { name: "Deadlines" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Deadlines");
});
