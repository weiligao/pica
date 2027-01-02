import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("deadlines lead to what they come from, and say what to do on a click", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Termine");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Termine");
  const rows = page.getByRole("listitem");
  await expect(rows.filter({ hasText: "Letzter Tag für die Säule 3a" })).toContainText("Beat");
  await expect(rows.filter({ hasText: "Rückzahlung nach Plan" })).toContainText("CHF 2'500.00");

  const rate = rows.filter({ hasText: "Fester Zinssatz endet" });
  await rate.getByRole("button", { name: "Fester Zinssatz endet" }).click();
  await expect(page.getByRole("dialog")).toContainText("bis wann du kündigen musst");
  await page.keyboard.press("Escape");
  await rate.getByRole("link").click();
  await expect(page.getByText("Zinssatz fest bis")).toBeVisible();
  await page.getByRole("link", { name: "Termine" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Termine");
});
