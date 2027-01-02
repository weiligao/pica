import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the menu leads to every page, under the name of its title", async ({ page }) => {
  await page.goto("/");
  for (const name of [
    ...["Prüfen", "Konten", "Verteilung", "Immobilien", "Pensionierung"],
    ...["Zahlungen", "Regelmässiges", "In der Familie", "Firmenspesen"],
    ...["Dokumente", "Steuern", "Einstellungen", "Profil"],
  ]) {
    // The number of open points comes after the name.
    await openFromMenu(page, name === "Prüfen" ? /^Prüfen( \(\d+ offen\))?$/ : name);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  }
});

test("the menu says how much there is to check", async ({ page }) => {
  await page.goto("/accounts");
  await expect(page.getByRole("link", { name: /^Prüfen \(\d+ offen\)$/ })).toBeVisible();
});

test("on a phone, the whole menu opens above the bar and closes again", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The menu is next to the page");
  await page.goto("/payments");
  const button = page.getByRole("button", { name: "Menü" });
  const title = page.getByText("Einnahmen und Ausgaben", { exact: true });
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
