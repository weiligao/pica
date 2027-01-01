import type { Page } from "@playwright/test";
import type { FoundPayments } from "@/lib/payments";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up payments are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const search = (page: Page) => page.getByRole("button", { name: "Suchen" }).click();

test("payments are found by text, and the search is still there on the way back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Zahlungen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zahlungen");
  await expect(rows(page).filter({ hasText: "Zins" })).toHaveCount(1);
  await page.getByLabel("Suche", { exact: true }).fill("miete");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "2 Zahlungen" })).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  // What somebody looks for is in no address, and so in no log.
  expect(page.url()).toBe(`${FAMILY_URL}/payments`);

  await rows(page).first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1.–30. November 2026");
  await page.goBack();
  await expect(page.getByLabel("Suche", { exact: true })).toHaveValue("miete");
  await expect(rows(page)).toHaveCount(2);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(page.getByLabel("Suche", { exact: true })).toHaveValue("");
  await expect(rows(page).filter({ hasText: "Zins" })).toHaveCount(1);
});

test("filters work together, and say when nothing fits", async ({ page }) => {
  await page.goto("/payments");
  await page.locator("summary").click();
  await page.getByLabel("Von", { exact: true }).fill("2026-11-01");
  await page.getByLabel("Bis", { exact: true }).fill("2026-11-30");
  await page.getByLabel("Richtung").selectOption("Eingang");
  const account = page.getByLabel("Konto", { exact: true });
  await account.selectOption(await account.locator("option", { hasText: "·· 2468" }).innerText());
  await expect(page.locator("summary")).toHaveText("Filter (4 gewählt)");
  await search(page);
  await expect(page.getByRole("status").filter({ hasText: "1 Zahlung" })).toBeVisible();
  await expect(rows(page)).toContainText("10.25");
  await page.getByLabel("Suche", { exact: true }).fill("Miete");
  await search(page);
  await expect(page.getByText("Keine Zahlung passt dazu.")).toBeVisible();
});

test("more are added below, and a failed search says so", async ({ page }) => {
  await page.goto("/payments");
  const shown = await rows(page).count();
  // The made-up family has too few payments: pretend that there is one more.
  await page.route("**/api/payments", async (route) => {
    const { after, ...first } = route.request().postDataJSON() as { after?: object; filters: object };
    const { total, payments } = (await (await route.fetch({ postData: first })).json()) as FoundPayments;
    await route.fulfill({
      json: {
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
