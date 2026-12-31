import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

/** The pages with accounts on them; `accessibility.spec.ts` has the empty ones. One that can be changed, one that can't. */
for (const account of [null, /^Überraschung/, /·· 1357/]) {
  test(`${account ? `the account ${account.source}` : "the list"} is accessible and fits the screen`, async ({
    page,
  }) => {
    await page.goto("/accounts");
    if (account) {
      await page.getByRole("link", { name: account }).click();
      await expect(page.getByRole("heading", { name: "Angaben" })).toBeVisible();
    }
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
