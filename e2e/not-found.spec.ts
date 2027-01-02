import { expect, test } from "./fixtures";

for (const path of ["/nothing-here", "/nothing/here", "/fr"]) {
  test(`the unknown page ${path} answers 404, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page).toHaveTitle("Page not found — Pica");
    await page.getByRole("link", { name: "Back to Pica" }).click();
    // Home, which sends strangers on.
    await expect(page).toHaveURL("/login");
  });
}
