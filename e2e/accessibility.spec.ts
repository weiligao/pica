import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, FIRST_PERSON } from "./people";

/** Every page gets an axe WCAG 2.2 AA scan and a no-horizontal-scroll check. */
const PUBLIC = ["/privacy", "/legal", "/login", "/join", "/recover", "/gibt-es-nicht"];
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
  "/import",
  "/import/setup",
  "/settings",
  "/settings/pdf-passwords",
  "/profile",
  "/group",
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
    for (const title of ["Alle Jahre als Tabelle", "Angaben zu Anna", "So rechnet Pica", "Annahmen ändern"]) {
      await page.getByText(title, { exact: true }).click();
    }
    await page.getByRole("button", { name: /Bezug von .* ändern$/ }).click();
    await page.getByRole("button", { name: "AHV-Rente in CHF" }).click();
    await expectAccessible(page);
  });

  test("an account and its statement are, too, also on a very narrow screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 1234/ }).click();
    await expect(page.getByRole("heading", { name: "Auszüge" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("link", { name: /November 2026/ }).click();
    await expect(page.getByRole("heading", { name: "Zahlungen" })).toBeVisible();
    await expectAccessible(page);
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 9753/ }).click();
    await expect(page.getByRole("heading", { name: "Anlagen" })).toBeVisible();
    await page
      .locator("summary")
      .filter({ hasText: /Gewinn|Verlust/ })
      .click();
    await page.getByText("Käufe, Verkäufe und Dividenden").click();
    await page.getByRole("button", { name: "Art von «Musterfonds Aktien Welt» ändern" }).click();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Anlagen", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Anlagen" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("link", { name: /November 2026/ }).click();
    await expect(page.getByText("Gesamtwert")).toBeVisible();
    await expectAccessible(page);
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 4711/ }).click();
    await expect(page.getByRole("heading", { name: "Erwartet im Alter" })).toBeVisible();
    await page.getByText("Alle Angaben als Liste").click();
    await page.getByRole("button", { name: "Erwartet im Alter" }).click();
    await expectAccessible(page);
    await page.getByRole("link", { name: /November 2026/ }).click();
    await expect(page.getByRole("link", { name: "Zurück zum Konto" })).toBeVisible();
    await expect(page.getByText("Einbezahlt")).toBeVisible();
    await expectAccessible(page);
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 8888/ }).click();
    await page.getByText("Alle Rückzahlungen").click();
    await page.getByRole("button", { name: "Rückzahlung planen" }).click();
    await page.getByRole("button", { name: "Wer die Schuld trägt" }).click();
    await expectAccessible(page);
    await page.goto("/properties");
    await page.getByText("Immobilie hinzufügen").click();
    await page.getByRole("button", { name: "Anteil", exact: true }).click();
    await expectAccessible(page);
    await page.goto("/properties");
    await page.getByRole("link", { name: /Wohnung am See/ }).click();
    for (const title of ["Anteile ändern", "Wert eintragen", /^Personen auf/]) {
      await page.getByText(title).click();
    }
    await expectAccessible(page);
    await page.goto("/payments");
    await page.getByText("Filter", { exact: true }).click();
    for (const name of ["Kategorie", "Konto"]) {
      await page.locator("summary").filter({ hasText: name }).click();
    }
    await page.getByRole("group", { name: "Richtung" }).getByText("Ausgang").click();
    await expect(page.getByRole("button", { name: "Ausgang entfernen" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Konto", exact: true })).toBeVisible();
    const chart = page.getByRole("region", { name: "Pro Monat" });
    await chart.getByText("Kategorie", { exact: true }).click();
    await chart.getByText("Alle Monate als Tabelle").click();
    await chart.getByRole("button", { name: "Verkehr" }).click();
    await expectAccessible(page);
    await page.goto("/documents");
    await page.getByRole("link", { name: /AGB/ }).click();
    await expect(page.getByRole("heading", { name: "Verlauf" })).toBeVisible();
    await expectAccessible(page);
  });
});
