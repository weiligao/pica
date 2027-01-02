import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the log says who changed what, and leads there", async ({ page, browser, isMobile }) => {
  const name = `Ferien ${isMobile ? "phone" : "computer"}`;
  const beat = await browser.newPage({ baseURL: FAMILY_URL, storageState: BEAT });
  await beat.goto("/accounts");
  // Other tests look for it by the beginning of its name.
  const path = await beat.getByRole("link", { name: /^Ferien/ }).getAttribute("href");
  const answer = await beat.evaluate(
    async ([url, wanted]) =>
      (
        await fetch(url ?? "", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: wanted }),
        })
      ).status,
    [`/api${path}`, name],
  );
  expect(answer).toBe(200);
  await beat.close();

  await page.goto("/");
  await openFromMenu(page, "Log");
  const entry = page
    .getByRole("listitem")
    .filter({ hasText: `Name: ${name} (before:` })
    .first();
  await expect(entry).toContainText("Beat");
  await expect(entry).toContainText("Account: Changed");

  // Only one person's.
  await page.getByRole("navigation", { name: "Done by" }).getByRole("link", { name: "Anna" }).click();
  await expect(page.getByText("Mortgage of a property: Added").first()).toBeVisible();
  await expect(page.getByText(`Name: ${name} (before:`)).toHaveCount(0);
  await page.getByRole("navigation", { name: "Done by" }).getByRole("link", { name: "Everybody" }).click();
  // Otherwise the next link could still be Anna's.
  await expect(entry).toBeVisible();

  // By account, where the heading names it once, for everybody and for one person.
  await page.getByRole("navigation", { name: "Grouped by" }).getByRole("link", { name: "Owner and account" }).click();
  const heading = page.getByRole("heading", { level: 3, name });
  await expect(heading).toBeVisible();
  await expect(entry).toContainText("Account: Changed");
  await expect(entry.getByRole("link")).toHaveCount(0);
  await page.getByRole("navigation", { name: "Done by" }).getByRole("link", { name: "Anna" }).click();
  await expect(page).toHaveURL(/group=account/);
  await expect(page.getByText(`Name: ${name} (before:`)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Properties" })).toBeVisible();
  await page.getByRole("navigation", { name: "Done by" }).getByRole("link", { name: "Everybody" }).click();
  await heading.getByRole("link").click();
  await expect(page).toHaveURL(path ?? "");
});

test("the log says what was proven and assumed in an import, and what is open", async ({ page }) => {
  await page.goto("/log");
  await page.getByRole("navigation", { name: "Done by" }).getByRole("link", { name: "Import" }).click();
  await expect(page).toHaveURL(/by=import/);
  await expect(page.getByText(/^Import: \d+$/).first()).toBeVisible();
  await expect(page.getByText(/^Set aside: \d+$/).first()).toBeVisible();
  await expect(page.getByText(/^Open question: \d+$/).first()).toBeVisible();
  await expect(page.getByText("Mortgage of a property: Added")).toHaveCount(0);

  // What went well is behind a click.
  const proven = page
    .getByText(/^Proven: The payments \(\d+\) add up to the closing balance$/)
    .filter({ visible: true });
  const before = await proven.count();
  await page
    .getByText(/^\d+ more$/)
    .first()
    .click();
  await expect.poll(() => proven.count()).toBeGreaterThan(before);
  await page
    .getByRole("link", { name: /^Assumed by Claude: Category \(payments: \d+\)$/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/accounts\/[^/]+\/[^/]+$/);
});
