import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

for (const [locale, title] of [
  ["zh-CN", "登录"],
  ["de-CH", "Anmelden"],
] as const) {
  test.describe(`a browser in ${locale}`, () => {
    test.use({ locale });

    test("gets the pages in it, at the same addresses", async ({ page }) => {
      await page.goto("/login");
      await expect(page).toHaveURL("/login");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      // An address that names a language, such as an old bookmark.
      await page.goto("/en/legal");
      await expect(page).toHaveURL("/legal");
    });
  });
}

test.describe("signed in", () => {
  test.use({ baseURL: FAMILY_URL, storageState: ANNA });

  test("the chosen language stays, whatever the browser's", async ({ page }) => {
    await page.goto("/profile");
    await page.getByRole("combobox", { name: "Language" }).selectOption({ label: "简体中文" });
    await page.getByRole("button", { name: "Save language" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("个人资料");
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("欢迎，Anna");
    await page.getByRole("link", { name: /需要核对$/ }).click();
    await expect(page).toHaveURL("/check");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("待核对");
  });

  for (const language of ["en", "zh", "de"]) {
    test(`every page of the menu works in ${language}`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "language", value: language, url: baseURL ?? "" }]);
      await page.goto("/");
      const paths = await page
        .locator("nav a")
        .evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute("href") ?? ""))]);
      expect(paths.length).toBeGreaterThan(3);
      for (const path of [
        ...new Set([...paths, "/accounts", "/assets", "/properties", "/regular", "/retirement", "/privacy", "/legal"]),
      ]) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", new RegExp(`^${language}-`));
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect([path, Math.max(wide, 0)]).toEqual([path, 0]);
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect([path, violations]).toEqual([path, []]);
      }
    });
  }
});
