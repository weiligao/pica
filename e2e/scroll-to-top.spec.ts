import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("a button in the corner scrolls back to the top, on phones only", async ({ page }, { project }) => {
  await page.goto("/accounts");
  const button = page.getByRole("button", { name: "Back to top" });
  await expect(button).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
  if (project.name === "desktop") {
    await expect(page.locator("button[aria-label='Back to top']")).toBeHidden();
    return;
  }
  await button.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button).toHaveCount(0);
});
