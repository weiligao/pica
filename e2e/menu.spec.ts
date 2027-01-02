import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the menu leads to every page, under the name of its title", async ({ page }) => {
  await page.goto("/");
  for (const name of [
    ...["To check", "Accounts", "Allocation", "Properties", "Retirement"],
    ...["Payments", "Recurring", "Within the family", "Work expenses"],
    ...["Documents", "Taxes", "Change history", "Settings", "Profile"],
  ]) {
    // The number of open points comes after the name.
    await openFromMenu(page, name === "To check" ? /^To check( \(\d+ open\))?$/ : name);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  }
});

test("the menu says how much there is to check", async ({ page }) => {
  await page.goto("/accounts");
  await expect(page.getByRole("link", { name: /^To check \(\d+ open\)$/ })).toBeVisible();
});

test("on a phone, the whole menu opens above the bar and closes again", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The menu is next to the page");
  await page.goto("/payments");
  const button = page.getByRole("button", { name: "Menu" });
  const title = page.getByText("Income and expenses", { exact: true });
  await button.click();
  await expect(title.last()).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(title.last()).toBeHidden();
  await button.click();
  // Also by the link to the page that is open.
  await page.locator("[popover] a[aria-current]").click();
  await expect(title.last()).toBeHidden();
});
