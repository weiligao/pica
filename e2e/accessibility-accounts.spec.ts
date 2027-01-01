import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL } from "./people";

test.use({ baseURL: FAMILY_URL });

/** axe's rules, and nothing wider than the screen. */
async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The pages with accounts on them; `accessibility.spec.ts` has the empty ones. One that can be changed, one that can't. */
for (const [account, storageState] of [
  [null, ANNA],
  [/^Ferien/, ANNA],
  [/·· 1357/, BEAT],
] as const) {
  test.describe(() => {
    test.use({ storageState });
    test(`${account ? `the account ${account.source}` : "the list"} is accessible and fits the screen`, async ({
      page,
    }) => {
      await page.goto("/accounts");
      if (account) {
        await page.getByRole("link", { name: account }).click();
        await expect(page.getByRole("heading", { name: "Angaben" })).toBeVisible();
      }
      await expectAccessible(page);
    });
  });
}

test.describe(() => {
  test.use({ storageState: ANNA });
  test("a statement with an open category is accessible and fits the screen", async ({ page }) => {
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 1234/ }).click();
    await page.getByRole("link", { name: /1\.–30\. November 2026/ }).click();
    await page.getByRole("button", { name: "Kategorie von «Lohn Beispiel AG» ändern" }).click();
    await expect(page.getByRole("combobox", { name: "Kategorie" })).toBeVisible();
    await expectAccessible(page);
  });
});
