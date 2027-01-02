import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, FIRST_PERSON } from "./people";

/** Every page gets an axe WCAG 2.2 AA scan and a no-horizontal-scroll check. */
const PUBLIC = ["/privacy", "/legal", "/login", "/join", "/recover", "/nothing-here"];
const SIGNED_IN = [
  "/",
  "/assets",
  "/properties",
  "/family-balances",
  "/retirement",
  "/company-expenses",
  "/regular",
  "/accounts",
  "/payments",
  "/documents",
  "/taxes",
  "/check",
  "/check/rules",
  "/deadlines",
  "/changes",
  "/import",
  "/import/setup",
  "/settings",
  "/settings/pdf-passwords",
  "/profile",
];
/** With figures, from the made-up family. */
const FAMILY = [
  "/",
  "/assets",
  "/properties",
  "/family-balances",
  "/retirement",
  "/company-expenses",
  "/regular",
  "/accounts",
  "/payments",
  "/documents",
  "/taxes",
  "/check",
  "/check/rules",
  "/deadlines",
  "/changes",
  "/changes?by=account",
];

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const path of [...PUBLIC, ...SIGNED_IN]) {
  test.describe(path, () => {
    test.use({ storageState: SIGNED_IN.includes(path) ? FIRST_PERSON : undefined });

    test("is accessible and does not scroll horizontally", async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expectAccessible(page);
    });
  });
}

test.describe("with figures", () => {
  test.use({ baseURL: FAMILY_URL, storageState: ANNA });

  for (const path of FAMILY) {
    test(`${path} is accessible and does not scroll horizontally`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expectAccessible(page);
    });
  }

  test("one person's retirement forecast is, too, also on a very narrow screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/retirement");
    await page.getByRole("group", { name: "Person" }).getByText("Anna").click();
    for (const title of ["All years as a table", "Details of Anna", "How Pica calculates", "Change assumptions"]) {
      await page.getByText(title, { exact: true }).click();
    }
    await page.getByRole("button", { name: /Change the payout of / }).click();
    await page.getByRole("button", { name: "AHV pension in CHF" }).click();
    await expectAccessible(page);
  });

  test("an account and its statement are, too, also on a very narrow screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 1234/ }).click();
    await expect(page.getByRole("heading", { name: "Statements" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("link", { name: /November 2026/ }).click();
    await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
    await expectAccessible(page);
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 9753/ }).click();
    await expect(page.getByRole("heading", { name: "Investments" })).toBeVisible();
    await page
      .locator("summary")
      .filter({ hasText: /Gain|Loss/ })
      .click();
    await page.getByText("Purchases, sales and dividends").click();
    await page.getByRole("button", { name: "Change the type of “Musterfonds Aktien Welt”" }).click();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Investments", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Investments" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("link", { name: /November 2026/ }).click();
    await expect(page.getByText("Total value")).toBeVisible();
    await expectAccessible(page);
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 4711/ }).click();
    await expect(page.getByRole("heading", { name: "Expected at retirement" })).toBeVisible();
    await page.getByText("All details as a list").click();
    await page.getByRole("button", { name: "Expected at retirement" }).click();
    await expectAccessible(page);
    await page.getByRole("link", { name: /November 2026/ }).click();
    await expect(page.getByRole("link", { name: "Back to the account" })).toBeVisible();
    await expect(page.getByText("Paid in")).toBeVisible();
    await expectAccessible(page);
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 8888/ }).click();
    await page.getByText("All repayments").click();
    await page.getByRole("button", { name: "Plan repayment" }).click();
    await page.getByRole("button", { name: "Who owes the debt" }).click();
    await expectAccessible(page);
    await page.goto("/properties");
    await page.getByText("Add property").click();
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expectAccessible(page);
    await page.goto("/properties");
    await page.getByRole("link", { name: /Wohnung am See/ }).click();
    for (const title of ["Change shares", "Enter value", /^Change the people on/]) {
      await page.getByText(title).click();
    }
    await expectAccessible(page);
    await page.goto("/payments");
    await page.getByText("Filters", { exact: true }).click();
    for (const name of ["Category", "Account"]) {
      await page.locator("summary").filter({ hasText: name }).click();
    }
    await page.getByRole("group", { name: "Direction" }).getByText("Money out").click();
    await expect(page.getByRole("button", { name: "Remove Money out" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Account", exact: true })).toBeVisible();
    const chart = page.getByRole("region", { name: "Per month" });
    await chart.getByText("Category", { exact: true }).click();
    await chart.getByText("All months as a table").click();
    await chart.getByRole("button", { name: "Transport" }).click();
    await expectAccessible(page);
    await page.goto("/documents");
    await page.getByRole("link", { name: /AGB/ }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    await expectAccessible(page);
  });
});
