import AxeBuilder from "@axe-core/playwright";
import { DOCUMENTS, SAMPLE_NUMBER } from "../scripts/sample-documents.mjs";
import { expect, test } from "./fixtures";
import { uploadDocument, useTool } from "./import-tools";
import { ANNA, BEAT, FAMILY_URL } from "./people";

// A browser without a window may refuse to copy unless it is allowed to.
test.use({ baseURL: FAMILY_URL, storageState: ANNA, permissions: ["clipboard-write"] });

test("the owner tries the import, reads the report and ends the dry run", async ({ page, request, browser }, info) => {
  // It is on for everybody, so it can't run twice at once. Nothing else is imported on this server.
  test.skip(info.project.name !== "desktop");
  await page.goto("/settings");
  await page.getByRole("link", { name: "Set up import" }).click();
  const folder = page.getByLabel("Folder for the import");
  const save = page.getByRole("button", { name: "Save folders" });
  await folder.fill("Finanzen?");
  await save.click();
  await expect(page.getByText(/^This isn't a path/)).toBeVisible();
  await folder.fill("/Familie/Finanzen/Inbox");
  await page.getByLabel(/^Another folder/).fill("Kopien");
  await save.click();
  await expect(page.getByText(/^Saved/)).toBeVisible();
  await expect(folder).toHaveValue("Familie/Finanzen");
  await page.getByRole("button", { name: "Copy text" }).click();
  await expect(page.getByRole("button", { name: "Copied", exact: true })).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Settings" }).click();
  await page.getByRole("link", { name: "Dry run" }).click();
  await expect(page.getByText("“Kopien/Inbox”")).toBeVisible();
  await expect(page.getByText("Not active", { exact: true })).toBeVisible();
  // Nothing moves when it starts, neither on a phone nor on a computer.
  const places = async () => {
    const tops = [];
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const part of await page.getByRole("main").locator("h1, h2, h3, button").all()) {
        tops.push((await part.boundingBox())?.y);
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    return tops;
  };
  const before = await places();
  await page.getByRole("button", { name: "Start dry run" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByText("Still empty. Now start the import in Claude.")).toBeVisible();
  expect(await places()).toEqual(before);

  // The page is reached only from the settings, which its way back leads to.
  await page.getByRole("main").getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("link", { name: "Dry run" })).toContainText("Active");
  await page.goto("/check");
  await expect(page.getByText("Dry run active")).toBeVisible();
  await expect(page.getByRole("link", { name: "Dry run" })).toHaveCount(0);
  await page.goto("/import");

  const file = (name: string) => ({ id: `file:///drive/${name}`, name });
  const files = ["november.pdf", "overview.pdf", "later.pdf"].map(file);
  const { run, inbox } = await useTool(request, "find_inbox", {});
  expect(inbox).toBe("Kopien/Inbox");
  await useTool(request, "check_inbox", { run, files });
  const { ticket } = await useTool(request, "submit_reading", {
    run,
    file: files[0],
    bank: "Probebank",
    account_numbers: [SAMPLE_NUMBER],
    account_last_digits: null,
    account_type: "everyday",
    currency: "CHF",
    holder_name: "Anna Muster",
    period_start: "2026-11-01",
    period_end: "2026-11-30",
    opening_balance: "1000.00",
    total_before_rounding: null,
    closing_balance: "4404.90",
    payments: [
      { date: "2026-11-05", amount: "5250.50", text: "Salary Example Ltd", payee: null, category: "income" },
      { date: "2026-11-12", amount: "-1800.00", text: "Rent Sample Street", payee: null, category: null },
      { date: "2026-11-20", amount: "-45.60", text: "Corner Shop", payee: null, category: null },
    ],
  });
  expect(await (await uploadDocument(request, ticket, DOCUMENTS["good.pdf"])).json()).toEqual({ status: "noted" });
  const aside = { run, file: files[1], reason: "several_accounts", title: "Vermögensausweis" };
  expect(await useTool(request, "set_aside", aside)).toEqual({ status: "noted" });

  // As when somebody comes back to the page. It also asks by itself from time to time.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Claude has brought 2 of 3 files.")).toBeVisible();
  const entry = (name: string) => page.getByRole("listitem").filter({ hasText: name });
  await expect(entry("november.pdf")).toContainText("Opening CHF 1'000.00, closing CHF 4'404.90 · Payments: 3");
  await expect(entry("november.pdf")).toContainText("in the folder “Banks/Probebank/Checking account 1234 CHF/2026”");
  await expect(entry("overview.pdf")).toContainText("Claude thinks it is: Vermögensausweis");
  await expect(page.getByRole("heading", { name: "Original not received yet (1)" })).toBeVisible();
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  // Somebody else only learns that it is on.
  const other = await (await browser.newContext({ baseURL: FAMILY_URL, storageState: BEAT })).newPage();
  await other.goto("/import");
  await expect(other).toHaveURL(/\/settings$/);
  await expect(other.getByRole("button", { name: "Family", exact: true })).toBeVisible();
  await expect(other.getByRole("link", { name: "Dry run" })).toHaveCount(0);
  await expect(other.getByRole("link", { name: "Set up import" })).toHaveCount(0);
  await other.goto("/import/setup");
  await expect(other).toHaveURL(/\/settings$/);
  await other.goto("/check");
  await expect(other.getByText("Nothing is being imported at the moment.")).toBeVisible();
  await other.context().close();

  await page.getByRole("button", { name: "Copy summary" }).click();
  await expect(page.getByRole("button", { name: "Copied", exact: true })).toBeVisible();

  const end = page.getByRole("button", { name: "End dry run" });
  const dialog = page.getByRole("dialog", { name: "End the dry run?" });
  await end.click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(end).toBeFocused();
  await expect(entry("november.pdf")).toBeVisible();
  await end.click();
  await dialog.getByRole("button", { name: "End dry run" }).click();
  await expect(page.getByText("Not active", { exact: true })).toBeVisible();
  await expect(entry("november.pdf")).toHaveCount(0);
  await page.goto("/accounts");
  await expect(page.getByText("Probebank")).toHaveCount(0);
});
