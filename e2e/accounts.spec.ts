import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

/** Desktop and phone share the family, so each changes another account. */
const ACCOUNT = { desktop: /·· 1234/, mobile: /·· 2468/ };

const open = async (page: Page, name: RegExp) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name: "Angaben" })).toBeVisible();
};

test("the accounts are listed by holder, the own ones first and the open ones last", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Konten" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Konten");
  const open = page.locator("section").filter({ has: page.getByRole("heading", { name: "Inhaber noch offen" }) });
  await expect(open.getByRole("link", { name: /^Ferien/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).last()).toHaveText("Inhaber noch offen");
  await expect(page.getByRole("heading", { name: "Beat", exact: true })).toBeVisible();
});

test("an account gets another name, type and holder", async ({ page }, { project }) => {
  await open(page, ACCOUNT[project.name as keyof typeof ACCOUNT]);
  const name = `Haushalt ${project.name}`;
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Art", { exact: true }).selectOption("Festgeld");
  await expect(page.getByText("für eine feste Zeit")).toBeVisible();
  await page.getByLabel("Inhaber", { exact: true }).selectOption("Noch offen");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Gespeichert." })).toBeVisible();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await page.reload();
  await expect(page.getByLabel("Art", { exact: true })).toHaveValue("time_deposit");
  await expect(page.getByLabel("Inhaber", { exact: true }).locator("option:checked")).toHaveText("Noch offen");

  // Without a name of its own it is called after its type again.
  await page.getByLabel("Name", { exact: true }).fill("  ");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Festgeld");
});

test("an unknown account is not found", async ({ page }) => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect((await page.goto(`/accounts/${id}`))?.status()).toBe(404);
  }
});

test.describe("somebody who isn't the owner", () => {
  test.use({ storageState: BEAT });

  test("can only look at an account, also their own", async ({ page, request }) => {
    await open(page, /·· 1357/);
    await expect(page.getByRole("definition").filter({ hasText: "Beat" })).toBeVisible();
    await expect(page.getByText("Nur Anna kann hier etwas ändern.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Speichern" })).toHaveCount(0);
    const answer = await request.patch(`/api${new URL(page.url()).pathname}`, {
      headers: { origin: FAMILY_URL },
      data: { name: "Neu" },
    });
    expect(answer.status()).toBe(403);
  });
});
