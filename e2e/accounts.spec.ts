import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL } from "./people";

test.use({ baseURL: FAMILY_URL, storageState: ANNA });

/** Desktop and phone share the family, so each changes another account. */
const ACCOUNT = { desktop: /·· 1234/, mobile: /·· 2468/ };

const open = async (page: Page, name: RegExp) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name: "Angaben" })).toBeVisible();
};

test("the accounts are listed by who holds them", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Konten" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Konten");
  const own = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Anna", exact: true }),
  });
  await expect(own.getByRole("link", { name: /^Überraschung/ })).toContainText("Privat");
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Anna");
  await expect(page.getByRole("heading", { name: "Beat", exact: true })).toBeVisible();
});

test("an account gets another name, type and holder, and the log tells", async ({ page }, { project }) => {
  await open(page, ACCOUNT[project.name as keyof typeof ACCOUNT]);
  const name = `Haushalt ${project.name}`;
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Art", { exact: true }).selectOption("Festgeld");
  await expect(page.getByText("für eine feste Zeit")).toBeVisible();
  const added = page.getByRole("checkbox", { checked: false }).first();
  const holder = await added.evaluate((box) => box.closest("label")?.textContent ?? "");
  expect(holder).not.toBe("");
  await added.check();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Gespeichert." })).toBeVisible();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  const entry = page.getByRole("listitem").filter({ hasText: `Name: ${name} (vorher: kein eigener Name)` });
  await expect(entry).toContainText("Anna, ");
  await expect(entry).toContainText("Art: Festgeld (vorher: ");
  await expect(entry).toContainText(new RegExp(`Inhaber: .*${holder}.* \\(vorher: `));

  // Without a name of its own it is called after its type again.
  await page.getByLabel("Name", { exact: true }).fill("  ");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Festgeld");
});

test("an account keeps at least one holder", async ({ page }) => {
  await open(page, /^Überraschung/);
  await page.getByRole("checkbox", { name: "Anna" }).uncheck();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Wähle mindestens eine Person, der das Konto gehört.",
  );
});

test("somebody else's account can only be looked at", async ({ page, request }) => {
  await open(page, /·· 1357/);
  await expect(page.getByRole("definition").filter({ hasText: "Beat" })).toBeVisible();
  await expect(page.getByText("Verwaltet von Beat")).toBeVisible();
  await expect(page.getByText("Nur Beat kann hier etwas ändern.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Änderungen" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Speichern" })).toHaveCount(0);
  const answer = await request.patch(`/api${new URL(page.url()).pathname}`, {
    headers: { origin: FAMILY_URL },
    data: { name: "Neu" },
  });
  expect(answer.status()).toBe(403);
});

test("an unknown account is not found", async ({ page }) => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect((await page.goto(`/accounts/${id}`))?.status()).toBe(404);
  }
});
