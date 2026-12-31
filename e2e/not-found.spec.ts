import { expect, test } from "./fixtures";

for (const path of ["/gibt-es-nicht", "/gibt/es/nicht", "/en"]) {
  test(`the unknown page ${path} answers 404, with a way home`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Seite nicht gefunden" })).toBeVisible();
    await expect(page).toHaveTitle("Seite nicht gefunden — Pica");
    await page.getByRole("link", { name: "Zurück zu Pica" }).click();
    // Home, which sends strangers on.
    await expect(page).toHaveURL("/login");
  });
}
