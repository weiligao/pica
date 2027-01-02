import { expect, test } from "./fixtures";

test("the footer leads to the legal pages, which name the operator", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Legal notice" }).click();
  await expect(page).toHaveURL("/legal");
  await expect(page.getByRole("main")).toContainText(
    "Erika Muster runs this installation of Pica privately for their own family.",
  );
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
});

test("a chosen appearance stays after a reload", async ({ page }) => {
  await page.goto("/login");
  await page.getByText("Dark", { exact: true }).click();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
