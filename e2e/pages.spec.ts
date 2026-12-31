import { expect, test } from "./fixtures";

test("the footer leads to the legal pages, which name the operator", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Pica" })).toBeVisible();
  await page.getByRole("link", { name: "Impressum" }).click();
  await expect(page).toHaveURL("/legal");
  await expect(page.getByRole("main")).toContainText("betreibt Erika Muster privat für die eigene Familie.");
  await page.getByRole("link", { name: "Datenschutz" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Datenschutz" })).toBeVisible();
});

test("a chosen appearance stays after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Dunkel", { exact: true }).click();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Dunkel" })).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
