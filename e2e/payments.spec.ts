import type { Page } from "@playwright/test";
import type { FoundPayments } from "@/lib/payments";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up payments are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const openFilters = (page: Page) => page.getByText("Filters", { exact: true }).click();
/** Opens one filter's list and leads to its choices. */
async function choicesOf(page: Page, name: string) {
  await page.locator("summary").filter({ hasText: name }).click();
  return page.getByRole("group", { name, exact: true });
}
const period = (page: Page) => page.getByRole("combobox", { name: "Period" });
const search = (page: Page) => page.getByRole("button", { name: "Search", exact: true }).click();

test("payments are found by text, and the search is still there on the way back", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Payments");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payments");
  await expect(rows(page).filter({ hasText: "Zins" })).toHaveCount(2);
  await page.getByRole("searchbox", { name: "Search for" }).fill("nebenkosten");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "2 payments" })).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  // What somebody looks for is in no address, and so in no log.
  expect(page.url()).toBe(`${FAMILY_URL}/payments`);

  await rows(page).first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1–30 November 2026");
  // The statement has other payments too; the one looked for stands out.
  const linked = page.locator("li[aria-current]");
  await expect(linked).toHaveCount(1);
  await expect(linked).toContainText("Nebenkosten");
  await expect(linked).toBeInViewport();
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "Search for" })).toHaveValue("nebenkosten");
  await expect(rows(page)).toHaveCount(2);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("searchbox", { name: "Search for" })).toHaveValue("");
  await expect(rows(page).filter({ hasText: "Zins" })).toHaveCount(2);
});

test("filters work together at once, and go one by one", async ({ page }) => {
  await page.goto("/payments");
  const status = page.getByRole("status").filter({ hasText: /payment/ });
  await openFilters(page);
  await page.getByRole("group", { name: "Direction" }).getByText("Money in").click();
  await expect(status).toHaveText("16 payments, the latest first");
  await period(page).selectOption("From – to");
  await page.getByLabel("From", { exact: true }).fill("2026-11-01");
  await expect(status).toHaveText("9 payments, the latest first");
  await (await choicesOf(page, "Account")).getByText("·· 2468").click();
  await expect(status).toHaveText("1 payment");
  await expect(rows(page)).toContainText("10.25");

  await page.getByRole("button", { name: "Remove Money in" }).click();
  await expect(page.getByRole("button", { name: "Remove Money in" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Direction" }).getByLabel("Both")).toBeChecked();
  await expect(page.getByRole("searchbox", { name: "Search for" })).toBeFocused();
  await page.getByRole("button", { name: /^Remove .*·· 2468/ }).click();
  await expect(status).toHaveText("21 payments, the latest first");
  await page.getByRole("button", { name: "Remove From 1 November 2026" }).click();
  await expect(status).toHaveText("38 payments, the latest first");

  await period(page).selectOption("2025");
  await expect(status).toHaveText("5 payments, the latest first");
  await period(page).selectOption("From – to");
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("2025-12-31");
  await page.getByRole("button", { name: "Remove 2025" }).click();
  await expect(status).toHaveText("38 payments, the latest first");
  await period(page).selectOption("Whole period");
  await expect(page.getByLabel("From", { exact: true })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Search for" }).fill("gibt es nicht");
  await search(page);
  await expect(page.getByText("No payment found.")).toBeVisible();
});

test("payments are filtered by category, or by none", async ({ page }) => {
  await page.goto("/payments");
  const status = page.getByRole("status").filter({ hasText: /payment/ });
  await openFilters(page);
  const category = await choicesOf(page, "Category");
  await category.getByText("Salary and other income", { exact: true }).click();
  await expect(status).toHaveText("4 payments, the latest first");
  await expect(rows(page).first()).toContainText("Salary and other income");
  await category.getByText("No category yet", { exact: true }).click();
  await expect(rows(page).filter({ hasText: "Lohn" })).toHaveCount(4);
  await expect(category.getByLabel("Salary and other income")).toBeChecked();
  await page.getByRole("button", { name: "Remove Salary and other income" }).click();
  await expect(rows(page).filter({ hasText: "Lohn" })).toHaveCount(0);
  await expect(rows(page).filter({ hasText: "Bäckerei am Platz" })).toContainText("No category yet");
  await page.getByRole("button", { name: "Remove No category yet" }).click();
  await expect(status).toHaveText("38 payments, the latest first");
  await expect(category.getByLabel("All categories")).toBeChecked();
});

test("the payments found are added up, without transfers between the accounts", async ({ page }) => {
  await page.goto("/payments");
  const sum = (name: string) => page.getByRole("main").locator("dl > div").filter({ hasText: name });
  await openFilters(page);
  await period(page).selectOption("From – to");
  await page.getByLabel("From", { exact: true }).fill("2026-09-01");
  await page.getByLabel("To", { exact: true }).fill("2026-09-30");
  await expect(page.getByText("Not counted: 2 transfers")).toBeVisible();
  await expect(sum("Money in")).toContainText("CHF 5'250.50");
  await expect(sum("Money out")).toContainText("CHF -1'800.00");
  await expect(sum("Difference")).toContainText("CHF 3'450.50");

  // Seen from the card alone, its bill was paid from outside.
  const accounts = await choicesOf(page, "Account");
  await accounts.getByText("·· 4321").click();
  await expect(sum("Money in")).toContainText("CHF 120.00");
  await expect(page.getByText("Not counted")).toHaveCount(0);
  // With the account that paid it, too, the money only moved.
  await accounts.getByText("·· 1234").click();
  await expect(page.getByText("Not counted: 2 transfers")).toBeVisible();
});

test("a closed list of choices says what is chosen, and accounts are in groups", async ({ page }) => {
  await page.goto("/payments");
  await openFilters(page);
  const summary = page.locator("summary").filter({ hasText: "Category" });
  await expect(summary).toContainText("All categories");
  const category = await choicesOf(page, "Category");
  await category.getByRole("group", { name: "Everyday life" }).getByText("Transport", { exact: true }).click();
  await expect(summary).toContainText("Transport");
  await category.getByText("Salary and other income", { exact: true }).click();
  await expect(summary).toContainText("2 selected");
  await summary.click();
  await expect(category).toBeHidden();
  const accounts = await choicesOf(page, "Account");
  await expect(accounts.getByRole("group", { name: /^Anna · / }).getByText("·· 1234")).toBeVisible();
});

test("only the answer to the latest choice counts", async ({ page }) => {
  await page.goto("/payments");
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/payments", async (route) => {
    const isFirst = route.request().postData()?.includes('"in"') ?? false;
    if (isFirst) {
      await held;
    }
    await route.continue();
  });
  await openFilters(page);
  const asked = page.waitForRequest("**/api/payments");
  await page.getByRole("group", { name: "Direction" }).getByText("Money in").click();
  await asked;
  await page.getByRole("group", { name: "Direction" }).getByText("Money out").click();
  const status = page.getByRole("status").filter({ hasText: /payment/ });
  await expect(status).toHaveText("22 payments, the latest first");
  const late = page.waitForResponse((response) => response.request().postData()?.includes('"in"') ?? false);
  release();
  await late;
  await expect(rows(page).filter({ hasText: "Lohn" })).toHaveCount(0);
  await expect(status).toHaveText("22 payments, the latest first");
});

test("asking for more doesn't drop a filter chosen just before", async ({ page }) => {
  await page.route("**/api/payments", async (route) => {
    const answer = (await (await route.fetch()).json()) as FoundPayments;
    await route.fulfill({ json: { ...answer, total: answer.total + 1 } });
  });
  await page.goto("/payments");
  await search(page);
  const more = page.getByRole("button", { name: "Show more" });
  await expect(more).toBeEnabled();
  await openFilters(page);
  await period(page).selectOption("From – to");
  // Typed in parts, so Pica waits a moment before it searches.
  await page.getByLabel("To", { exact: true }).fill("2025-12-31");
  await more.click();
  await expect(rows(page)).toHaveCount(5);
  await expect(rows(page).filter({ hasText: "Bäckerei am Platz" })).toBeVisible();
});

test("a text counts as a filter only once it is searched for", async ({ page }) => {
  await page.goto("/payments");
  const text = page.getByRole("searchbox", { name: "Search for" });
  await text.fill("nebenkosten");
  const remove = page.getByRole("button", { name: "Remove “nebenkosten”" });
  await expect(remove).toHaveCount(0);
  await search(page);
  await expect(rows(page)).toHaveCount(2);
  await remove.click();
  await expect(rows(page)).toHaveCount(38);
  await expect(text).toHaveValue("");
});

test("more are added below, and a failed search says so", async ({ page }) => {
  await page.goto("/payments");
  const shown = await rows(page).count();
  // The made-up family has too few payments: pretend that there is one more.
  await page.route("**/api/payments", async (route) => {
    const { after, ...first } = route.request().postDataJSON() as { after?: object; filters: object };
    const { total, sums, payments } = (await (await route.fetch({ postData: first })).json()) as FoundPayments;
    await route.fulfill({
      json: {
        sums: after ? null : sums,
        total: total + 1,
        payments: after ? payments.slice(0, 1).map((payment) => ({ ...payment, id: "x", text: "Kiosk" })) : payments,
      },
    });
  });
  await search(page);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(rows(page)).toHaveCount(shown + 1);
  await expect(rows(page).last()).toContainText("Kiosk");
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);

  await page.route("**/api/payments", (route) => route.fulfill({ status: 429, json: { error: "too_many" } }));
  await search(page);
  await expect(page.getByRole("alert").filter({ hasText: "Too many attempts" })).toBeVisible();
  await expect(rows(page)).toHaveCount(shown + 1);
});

test("the chart shows each month, split as asked, and follows the filters", async ({ page }) => {
  await page.goto("/payments");
  const chart = page.getByRole("region", { name: "Per month" });
  const row = (name: string) => chart.getByRole("row").filter({ has: page.getByRole("rowheader", { name }) });
  await expect(chart.getByRole("table", { name: "November 2026, CHF" })).toBeVisible();
  await expect(row("Total")).toContainText("7'660.75");
  await expect(row("Total")).toContainText("-2'714.20");
  await expect(row("Difference")).toContainText("4'946.55");

  // By keyboard, to September, with a missing statement that no other test notes as not existing.
  await chart.getByRole("radio", { name: /^November 2026/ }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(chart.getByRole("radio", { name: /^September 2026/ })).toBeChecked();
  await expect(chart.getByText(/statements are missing: .*·· 3311/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");

  await chart.getByText("Category", { exact: true }).click();
  await expect(row("Transport")).toContainText("-64.00");
  const transport = chart.getByRole("button", { name: "Transport" });
  const faded = chart.locator(".opacity-20");
  await expect(faded).toHaveCount(0);
  await transport.click();
  await expect(transport).toHaveAttribute("aria-pressed", "true");
  await expect(faded).not.toHaveCount(0);
  await transport.click();
  await expect(faded).toHaveCount(0);
  await openFilters(page);
  await page.getByRole("group", { name: "Direction" }).getByText("Money out").click();
  await expect(row("Salary and other income")).toHaveCount(0);
  await expect(row("Total")).toContainText("-2'714.20");
  // One month needs no chart.
  await period(page).selectOption("From – to");
  await page.getByLabel("From", { exact: true }).fill("2026-11-01");
  await expect(chart).toHaveCount(0);
});

test("an account shows its balance over time, and leads to its payments", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  const chart = page.getByRole("region", { name: "Balance over time" });
  const amount = chart.getByRole("paragraph").first();
  await expect(amount).toHaveText("30 November 2026: CHF 8'425.05");
  await chart.getByRole("button", { name: "Balance over time" }).click();
  await expect(chart.getByText(/line is broken/)).toBeVisible();
  await chart.getByRole("radio", { name: /^30 November 2026/ }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(amount).toHaveText("30 September 2026: CHF 6'530.50");

  await page.getByRole("link", { name: "Payments of this account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payments");
  const remove = page.getByRole("button", { name: /^Remove .*·· 1234/ });
  await expect(remove).toBeVisible();
  await expect(rows(page)).toHaveCount(11);
  // The link counts once, not again after the filter is gone.
  await remove.click();
  await expect(rows(page)).toHaveCount(38);
  await page.reload();
  await expect(rows(page)).toHaveCount(38);
});
