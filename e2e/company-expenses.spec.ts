import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. Tests run at the same time, so this one leaves them as they were.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to each month's work expenses, to copy them as a table", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Firmenspesen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Firmenspesen");
  const october = page.getByRole("group").filter({ has: page.getByRole("heading", { name: "Oktober 2026" }) });
  // Paid back, so it is folded.
  await expect(october).toContainText("Zurückbezahlt am 20. November 2026");
  await expect(october.getByText("Hotel Beispiel")).toBeHidden();
  await october.getByRole("heading").click();
  await expect(october.getByRole("definition")).toHaveText("CHF 244.00");
  await expect(page.getByRole("listitem").filter({ hasText: "Für Oktober 2026" })).toContainText("CHF 244.00");

  await page.evaluate(() => {
    navigator.clipboard.writeText = (text) => {
      document.documentElement.dataset.copied = text;
      return Promise.resolve();
    };
  });
  await october.getByRole("button", { name: "Als Tabelle kopieren" }).click();
  await expect(october.getByText("Kopiert")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.copied)).toBe(
    [
      "Datum\tBezahlt an\tKategorie\tBetrag\tWährung",
      "06.10.2026\tHotel Beispiel\tReisen\t180.00\tCHF",
      "07.10.2026\tGasthof Muster\tRestaurants\t64.00\tCHF",
      "Zusammen\t\t\t244.00\tCHF",
    ].join("\n"),
  );
  await october.getByText("Hotel Beispiel").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1.–31. Oktober 2026");
});

test("a month is paid back by hand, and a payment marked on its statement", async ({ page }, { project }) => {
  test.skip(project.name === "mobile", "Both would change the same payment at once");
  await page.goto("/company-expenses");
  const november = page.getByRole("group").filter({ has: page.getByRole("heading", { name: "November 2026" }) });
  await expect(november).toContainText("Noch offen");
  // The next salary is suggested. Only looked at what is sent, as other tests look at November's sums.
  const how = november.getByLabel("Zurückbezahlt mit");
  await expect(how.locator("option:checked")).toHaveText("Lohn vom 25. November 2026");
  const sent: unknown[] = [];
  await page.route("**/api/company-expenses", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await november.getByRole("button", { name: "Als zurückbezahlt markieren" }).click();
  await expect(november.getByRole("status")).toHaveText(
    "Gespeichert. Dieser Teil des Lohns zählt nicht als Einkommen.",
  );
  expect(sent).toEqual([{ paymentIds: [expect.any(String)], salaryId: expect.any(String) }]);
  await page.unroute("**/api/company-expenses");

  await how.selectOption("Separat, nicht mit dem Lohn");
  await november.getByRole("button", { name: "Als zurückbezahlt markieren" }).click();
  await expect(november.getByRole("status")).toHaveText("Gespeichert. Der Monat ist zurückbezahlt.");
  await expect(page.getByRole("definition").filter({ hasText: "Nichts" })).toBeVisible();
  await november.getByRole("button", { name: "Wieder als offen markieren" }).click();
  await expect(page.getByRole("definition").filter({ hasText: "CHF 320.00" })).toHaveCount(2);

  // Another payment, as other tests look at the sums of November.
  await page.goto("/payments");
  await page.getByRole("link", { name: /Bäckerei am Platz/ }).click();
  const bakery = page.getByRole("listitem").filter({ hasText: "Bäckerei am Platz" });
  await bakery.getByRole("button", { name: /Kategorie von/ }).click();
  await bakery.getByRole("button", { name: /^Als Firmenspesen markieren/ }).click();
  await expect(bakery.getByRole("link", { name: "Firmenspesen" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
  await bakery.getByRole("button", { name: /^Markierung als Firmenspesen entfernen/ }).click();
  await expect(bakery.getByRole("link", { name: "Firmenspesen" })).toHaveCount(0);
});
