import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to regular income and fixed costs, each leading to its statement", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Regelmässige Einnahmen und Fixkosten" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Regelmässige Einnahmen und Fixkosten");
  const sum = (name: string) => page.getByRole("main").locator("dl > div").filter({ hasText: name });
  await expect(sum("Regelmässige Einnahmen")).toContainText("CHF 7'650.50");
  await expect(sum("Fixkosten")).toContainText("CHF -183.33");
  await expect(sum("Bleibt für alles andere")).toContainText("CHF 7'467.17");

  // The highest first.
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveText([
    /^Beispiel .*CHF 5'250\.50$/,
    /^Petra Beispiel .*CHF 2'400\.00$/,
    /^Hausverwaltung Muster .*CHF -183\.33$/,
  ]);
  await expect(rows.first()).toContainText("Jeden Monat, mindestens seit November 2025");
  await expect(rows.first()).toContainText("Zuletzt am 25. November 2026");
  await expect(rows.nth(1)).toContainText("Jeden Monat, mindestens seit Dezember 2025");
  await expect(rows.last()).toContainText("CHF -550.00 alle drei Monate, mindestens seit November 2025");
  await rows.first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1.–30. November 2026");
});
