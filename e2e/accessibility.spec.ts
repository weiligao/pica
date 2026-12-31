import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { FIRST_PERSON } from "./people";

/** Every page gets an axe WCAG 2.2 AA scan and a no-horizontal-scroll check. */
const PUBLIC = ["/privacy", "/legal", "/login", "/join", "/recover", "/gibt-es-nicht"];
const SIGNED_IN = ["/", "/accounts", "/profile", "/group"];

for (const path of [...PUBLIC, ...SIGNED_IN]) {
  test.describe(path, () => {
    test.use({ storageState: SIGNED_IN.includes(path) ? FIRST_PERSON : undefined });

    test("has no WCAG 2.2 AA violations", async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });

    test("does not scroll horizontally", async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}
