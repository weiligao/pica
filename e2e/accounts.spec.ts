import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL, openFromMenu } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

/** Desktop and phone share the family, so each changes another account. */
const ACCOUNT = { desktop: /·· 2211/, mobile: /·· 2468/ };

const open = async (page: Page, name: RegExp) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
};

test("the accounts are listed by holder, the own ones first and the open ones last", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Accounts");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Accounts");
  const open = page.locator("section").filter({ has: page.getByRole("heading", { name: "Owner not chosen yet" }) });
  await expect(open.getByRole("link", { name: /^Ferien/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).last()).toHaveText("Owner not chosen yet");
  await expect(page.getByRole("heading", { name: "Beat", exact: true })).toBeVisible();

  const anna = page.locator("section").filter({ has: page.getByRole("heading", { name: "Anna", exact: true }) });
  await expect(anna.getByRole("heading", { level: 3 })).toHaveText(["Musterbank", "Musterkasse"]);
  const atBank = anna.getByRole("list").filter({ has: page.getByRole("link", { name: /·· 1234/ }) });
  await expect(atBank.getByRole("link", { name: /·· 8888/ })).toBeVisible();
  await expect(atBank).not.toContainText("Musterbank");
});

test("an account gets another name, type and holder", async ({ page }, { project }) => {
  await open(page, ACCOUNT[project.name as keyof typeof ACCOUNT]);
  const name = `Haushalt ${project.name}`;
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("combobox", { name: "Type" }).selectOption("Time deposit");
  await page.getByRole("button", { name: "Type", exact: true }).press("Enter");
  await expect(page.getByRole("dialog", { name: "Type" })).toContainText("for a fixed time");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Owner" }).selectOption("Not chosen yet");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Type" })).toHaveValue("time_deposit");
  await expect(page.getByRole("combobox", { name: "Owner" }).locator("option:checked")).toHaveText("Not chosen yet");

  // A time deposit has an end, which comes up under the deadlines while there is money on it.
  const soon = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await page.getByRole("button", { name: "Enter interest and end" }).click();
  await page.getByLabel("Last day").fill(soon);
  await page.getByLabel("Interest rate per year").fill("1,25");
  await page
    .getByRole("main")
    .locator("form", { hasText: "Interest rate per year" })
    .getByRole("button", { name: "Save" })
    .click();
  await expect(page.getByRole("definition").filter({ hasText: "1.25% per year" })).toBeVisible();
  if (project.name === "mobile") {
    const account = page.url();
    await page.goto("/");
    await page.getByRole("link", { name: /^\d+ deadline/ }).click();
    const row = page.getByRole("listitem").filter({ hasText: "Time deposit ends" });
    await expect(row).toContainText(new Date(soon).toLocaleDateString("en-CH", { dateStyle: "long", timeZone: "UTC" }));
    await row.getByRole("link").click();
    await expect(page).toHaveURL(account);
  }

  // Without a name of its own it is called after its type again.
  await page.getByRole("textbox", { name: "Name" }).fill("  ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Time deposit");
});

test("an account links to its bank's website", async ({ page }) => {
  await open(page, /·· 1234/);
  const link = page.getByRole("link", { name: "Sign in to Musterbank" });
  await expect(link).toHaveAttribute("href", "https://musterbank.example/login");
});

test("a bank's website is typed in once for all its accounts", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would change the same bank");
  await open(page, /·· 2468/);
  const link = page.getByRole("link", { name: "Sign in to Beispielbank" });
  await expect(link).toHaveCount(0);
  const website = page.getByRole("textbox", { name: "Online banking" });
  await website.fill("http://beispielbank.example");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "has to start with “https://”" })).toBeVisible();
  await website.fill("beispielbank.example");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(link).toHaveAttribute("href", "https://beispielbank.example/");
  await expect(website).toHaveValue("https://beispielbank.example/");

  await open(page, /·· 1357/);
  await expect(link).toBeVisible();
  await page.getByRole("textbox", { name: "Online banking" }).fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(link).toHaveCount(0);
});

test("an unknown account is not found", async ({ page }) => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect((await page.goto(`/accounts/${id}`))?.status()).toBe(404);
  }
});

test.describe("somebody who isn't the owner", () => {
  test.use({ storageState: BEAT });

  test("changes an account too", async ({ page }, { project }) => {
    test.skip(project.name !== "desktop", "Both would change the same account");
    await open(page, /·· 1357/);
    for (const [name, title] of [
      ["Säule 3a", "Säule 3a"],
      ["", "Retirement account"],
    ] as const) {
      await page.getByRole("textbox", { name: "Name" }).fill(name);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    }
  });
});
