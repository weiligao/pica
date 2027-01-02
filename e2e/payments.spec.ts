import type { Page } from "@playwright/test";
import type { FoundPayments } from "@/lib/payments";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up payments are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const openFilters = (page: Page) => page.getByText("Filter", { exact: true }).click();
/** Opens one filter's list and leads to its choices. */
async function choicesOf(page: Page, name: string) {
  await page.locator("summary").filter({ hasText: name }).click();
  return page.getByRole("group", { name, exact: true });
}
const period = (page: Page) => page.getByRole("combobox", { name: "Zeitraum" });
const search = (page: Page) => page.getByRole("button", { name: "Suchen" }).click();

test("payments are found by text, and the search is still there on the way back", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Zahlungen");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zahlungen");
  await expect(rows(page).filter({ hasText: "Zins" })).toHaveCount(2);
  await page.getByRole("searchbox", { name: "Suche" }).fill("nebenkosten");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "2 Zahlungen" })).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  // What somebody looks for is in no address, and so in no log.
  expect(page.url()).toBe(`${FAMILY_URL}/payments`);

  await rows(page).first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1.–30. November 2026");
  // The statement has other payments too; the one looked for stands out.
  const linked = page.locator("li[aria-current]");
  await expect(linked).toHaveCount(1);
  await expect(linked).toContainText("Nebenkosten");
  await expect(linked).toBeInViewport();
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "Suche" })).toHaveValue("nebenkosten");
  await expect(rows(page)).toHaveCount(2);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(page.getByRole("searchbox", { name: "Suche" })).toHaveValue("");
  await expect(rows(page).filter({ hasText: "Zins" })).toHaveCount(2);
});

test("filters work together at once, and go one by one", async ({ page }) => {
  await page.goto("/payments");
  const status = page.getByRole("status").filter({ hasText: /Zahlung/ });
  await openFilters(page);
  await page.getByRole("group", { name: "Richtung" }).getByText("Eingang").click();
  await expect(status).toHaveText("16 Zahlungen, die neusten zuerst");
  await period(page).selectOption("Von – bis");
  await page.getByLabel("Von", { exact: true }).fill("2026-11-01");
  await expect(status).toHaveText("9 Zahlungen, die neusten zuerst");
  await (await choicesOf(page, "Konto")).getByText("·· 2468").click();
  await expect(status).toHaveText("1 Zahlung");
  await expect(rows(page)).toContainText("10.25");

  await page.getByRole("button", { name: "Eingang entfernen" }).click();
  await expect(page.getByRole("button", { name: "Eingang entfernen" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Richtung" }).getByLabel("Alle")).toBeChecked();
  await expect(page.getByRole("searchbox", { name: "Suche" })).toBeFocused();
  await page.getByRole("button", { name: /·· 2468.* entfernen/ }).click();
  await expect(status).toHaveText("21 Zahlungen, die neusten zuerst");
  await page.getByRole("button", { name: "Ab 1. November 2026 entfernen" }).click();
  await expect(status).toHaveText("38 Zahlungen, die neusten zuerst");

  await period(page).selectOption("2025");
  await expect(status).toHaveText("5 Zahlungen, die neusten zuerst");
  await period(page).selectOption("Von – bis");
  await expect(page.getByLabel("Bis", { exact: true })).toHaveValue("2025-12-31");
  await page.getByRole("button", { name: "2025 entfernen" }).click();
  await expect(status).toHaveText("38 Zahlungen, die neusten zuerst");
  await period(page).selectOption("Ganzer Zeitraum");
  await expect(page.getByLabel("Von", { exact: true })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Suche" }).fill("gibt es nicht");
  await search(page);
  await expect(page.getByText("Keine Zahlung gefunden.")).toBeVisible();
});

test("payments are filtered by category, or by none", async ({ page }) => {
  await page.goto("/payments");
  const status = page.getByRole("status").filter({ hasText: /Zahlung/ });
  await openFilters(page);
  const category = await choicesOf(page, "Kategorie");
  await category.getByText("Einkommen", { exact: true }).click();
  await expect(status).toHaveText("4 Zahlungen, die neusten zuerst");
  await expect(rows(page).first()).toContainText("Einkommen");
  await category.getByText("Kategorie offen", { exact: true }).click();
  await expect(rows(page).filter({ hasText: "Lohn" })).toHaveCount(4);
  await expect(category.getByLabel("Einkommen")).toBeChecked();
  await page.getByRole("button", { name: "Einkommen entfernen" }).click();
  await expect(rows(page).filter({ hasText: "Lohn" })).toHaveCount(0);
  await expect(rows(page).filter({ hasText: "Bäckerei am Platz" })).toContainText("Kategorie offen");
  await page.getByRole("button", { name: "Kategorie offen entfernen" }).click();
  await expect(status).toHaveText("38 Zahlungen, die neusten zuerst");
  await expect(category.getByLabel("Alle Kategorien")).toBeChecked();
});

test("the payments found are added up, without transfers between the accounts", async ({ page }) => {
  await page.goto("/payments");
  const sum = (name: string) => page.getByRole("main").locator("dl > div").filter({ hasText: name });
  await openFilters(page);
  await period(page).selectOption("Von – bis");
  await page.getByLabel("Von", { exact: true }).fill("2026-09-01");
  await page.getByLabel("Bis", { exact: true }).fill("2026-09-30");
  await expect(page.getByText("Nicht mitgezählt: 2 Überträge")).toBeVisible();
  await expect(sum("Eingang")).toContainText("CHF 5'250.50");
  await expect(sum("Ausgang")).toContainText("CHF -1'800.00");
  await expect(sum("Unterschied")).toContainText("CHF 3'450.50");

  // Seen from the card alone, its bill was paid from outside.
  const accounts = await choicesOf(page, "Konto");
  await accounts.getByText("·· 4321").click();
  await expect(sum("Eingang")).toContainText("CHF 120.00");
  await expect(page.getByText("Nicht mitgezählt")).toHaveCount(0);
  // With the account that paid it, too, the money only moved.
  await accounts.getByText("·· 1234").click();
  await expect(page.getByText("Nicht mitgezählt: 2 Überträge")).toBeVisible();
});

test("a closed list of choices says what is chosen, and accounts are in groups", async ({ page }) => {
  await page.goto("/payments");
  await openFilters(page);
  const summary = page.locator("summary").filter({ hasText: "Kategorie" });
  await expect(summary).toContainText("Alle Kategorien");
  const category = await choicesOf(page, "Kategorie");
  await category.getByRole("group", { name: "Alltag" }).getByText("Verkehr", { exact: true }).click();
  await expect(summary).toContainText("Verkehr");
  await category.getByText("Einkommen", { exact: true }).click();
  await expect(summary).toContainText("2 gewählt");
  await summary.click();
  await expect(category).toBeHidden();
  const accounts = await choicesOf(page, "Konto");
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
  await page.getByRole("group", { name: "Richtung" }).getByText("Eingang").click();
  await asked;
  await page.getByRole("group", { name: "Richtung" }).getByText("Ausgang").click();
  const status = page.getByRole("status").filter({ hasText: /Zahlung/ });
  await expect(status).toHaveText("22 Zahlungen, die neusten zuerst");
  const late = page.waitForResponse((response) => response.request().postData()?.includes('"in"') ?? false);
  release();
  await late;
  await expect(rows(page).filter({ hasText: "Lohn" })).toHaveCount(0);
  await expect(status).toHaveText("22 Zahlungen, die neusten zuerst");
});

test("asking for more doesn't drop a filter chosen just before", async ({ page }) => {
  await page.route("**/api/payments", async (route) => {
    const answer = (await (await route.fetch()).json()) as FoundPayments;
    await route.fulfill({ json: { ...answer, total: answer.total + 1 } });
  });
  await page.goto("/payments");
  await search(page);
  const more = page.getByRole("button", { name: "Mehr anzeigen" });
  await expect(more).toBeEnabled();
  await openFilters(page);
  await period(page).selectOption("Von – bis");
  // Typed in parts, so Pica waits a moment before it searches.
  await page.getByLabel("Bis", { exact: true }).fill("2025-12-31");
  await more.click();
  await expect(rows(page)).toHaveCount(5);
  await expect(rows(page).filter({ hasText: "Bäckerei am Platz" })).toBeVisible();
});

test("a text counts as a filter only once it is searched for", async ({ page }) => {
  await page.goto("/payments");
  const text = page.getByRole("searchbox", { name: "Suche" });
  await text.fill("nebenkosten");
  const remove = page.getByRole("button", { name: "«nebenkosten» entfernen" });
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
  await page.getByRole("button", { name: "Mehr anzeigen" }).click();
  await expect(rows(page)).toHaveCount(shown + 1);
  await expect(rows(page).last()).toContainText("Kiosk");
  await expect(page.getByRole("button", { name: "Mehr anzeigen" })).toHaveCount(0);

  await page.route("**/api/payments", (route) => route.fulfill({ status: 429, json: { error: "too_many" } }));
  await search(page);
  await expect(page.getByRole("alert").filter({ hasText: "Zu viele Versuche" })).toBeVisible();
  await expect(rows(page)).toHaveCount(shown + 1);
});

test("the chart shows each month, split as asked, and follows the filters", async ({ page }) => {
  await page.goto("/payments");
  const chart = page.getByRole("region", { name: "Pro Monat" });
  const row = (name: string) => chart.getByRole("row").filter({ has: page.getByRole("rowheader", { name }) });
  await expect(chart.getByRole("table", { name: "November 2026, CHF" })).toBeVisible();
  await expect(row("Zusammen")).toContainText("7'660.75");
  await expect(row("Zusammen")).toContainText("-2'714.20");
  await expect(row("Unterschied")).toContainText("4'946.55");

  // By keyboard, to October, with missing statements.
  await chart.getByRole("radio", { name: /^November 2026/ }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(chart.getByRole("radio", { name: /^Oktober 2026/ })).toBeChecked();
  await expect(chart.getByText(/es fehlen Auszüge: .*·· 1234/)).toBeVisible();
  await page.keyboard.press("ArrowRight");

  await chart.getByText("Kategorie", { exact: true }).click();
  await expect(row("Verkehr")).toContainText("-64.00");
  const transport = chart.getByRole("button", { name: "Verkehr" });
  const faded = chart.locator(".opacity-20");
  await expect(faded).toHaveCount(0);
  await transport.click();
  await expect(transport).toHaveAttribute("aria-pressed", "true");
  await expect(faded).not.toHaveCount(0);
  await transport.click();
  await expect(faded).toHaveCount(0);
  await openFilters(page);
  await page.getByRole("group", { name: "Richtung" }).getByText("Ausgang").click();
  await expect(row("Einkommen")).toHaveCount(0);
  await expect(row("Zusammen")).toContainText("-2'714.20");
  // One month needs no chart.
  await period(page).selectOption("Von – bis");
  await page.getByLabel("Von", { exact: true }).fill("2026-11-01");
  await expect(chart).toHaveCount(0);
});

test("an account shows its balance over time, and leads to its payments", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  const chart = page.getByRole("region", { name: "Kontostand im Verlauf" });
  const amount = chart.getByRole("paragraph").first();
  await expect(amount).toHaveText("30. November 2026: CHF 8'425.05");
  await chart.getByRole("button", { name: "Kontostand im Verlauf" }).click();
  await expect(chart.getByText(/Linie unterbrochen/)).toBeVisible();
  await chart.getByRole("radio", { name: /^30. November 2026/ }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(amount).toHaveText("30. September 2026: CHF 6'530.50");

  await page.getByRole("link", { name: "Zahlungen dieses Kontos" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zahlungen");
  const remove = page.getByRole("button", { name: /·· 1234.* entfernen/ });
  await expect(remove).toBeVisible();
  await expect(rows(page)).toHaveCount(11);
  // The link counts once, not again after the filter is gone.
  await remove.click();
  await expect(rows(page)).toHaveCount(38);
  await page.reload();
  await expect(rows(page)).toHaveCount(38);
});
