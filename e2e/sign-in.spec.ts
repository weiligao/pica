import type { Browser } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addDevice, ANNA, FAMILY_URL, FIRST_PERSON, invite, join, noteRecoveryCode } from "./people";

/** A link the first person made in their own browser. */
async function invitation(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ storageState: FIRST_PERSON, baseURL });
  const page = await context.newPage();
  const link = await invite(page, FIRST_PERSON);
  await context.close();
  return link;
}

test("a person joins with an invitation, signs out and in again", async ({ page, browser, baseURL }, {
  project,
  retry,
}) => {
  const link = await invitation(browser, baseURL);
  const name = `Anna ${project.name} ${retry}`;
  await join(page, link, name);
  await page.getByRole("link", { name: "Einstellungen" }).click();
  await page.getByRole("link", { name: "Familie" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Reto" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `${name} (du)` })).toBeVisible();

  await expect(page.getByRole("main").getByRole("link", { name: "Einstellungen" })).toBeVisible();
  await page.getByRole("link", { name: "Profil" }).click();
  // Again if the first click came before the page's code was ready.
  await expect(async () => {
    await page.getByRole("button", { name: "Abmelden", exact: true }).click({ timeout: 1000 });
    await expect(page).toHaveURL("/login", { timeout: 2000 });
  }).toPass();

  // The same link doesn't work twice.
  await page.goto(link);
  await page.getByLabel("Dein Name").fill("Eva");
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Dieser Link ist nicht mehr gültig. Bitte um einen neuen.",
  );

  await page.goto("/login");
  await page.getByRole("button", { name: "Mit Passkey anmelden" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Willkommen, ${name}`);
});

test("a lost device: the recovery code gives a new passkey", async ({ page, browser, baseURL }, { project, retry }) => {
  const name = `Beat ${project.name} ${retry}`;
  const { device, recoveryCode } = await join(page, await invitation(browser, baseURL), name);
  await device.remove();
  await page.context().clearCookies();
  await addDevice(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Mit Passkey anmelden" }).click();
  await expect(page.getByRole("main").getByRole("alert")).not.toBeEmpty();
  await page.getByRole("link", { name: /Notfallcode/ }).click();
  await page.getByLabel("Notfallcode", { exact: true }).fill(recoveryCode.toLowerCase());
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  expect(await noteRecoveryCode(page)).not.toBe(recoveryCode);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Willkommen, ${name}`);
});

test("a second passkey can be added, and the first removed", async ({ page, browser, baseURL }, { project, retry }) => {
  const { device } = await join(page, await invitation(browser, baseURL), `Cleo ${project.name} ${retry}`);
  await page.goto("/profile");
  const passkeys = page.getByRole("listitem").filter({ hasText: /^Passkey vom / });
  const remove = page.getByRole("button", { name: /^Passkey vom .* entfernen$/ });
  await expect(passkeys).toHaveCount(1);
  await expect(remove).toHaveCount(0);
  const add = page.getByRole("button", { name: "Passkey hinzufügen" });
  const create = page.getByRole("button", { name: "Neuen Passkey erstellen" });
  await add.click();
  await expect(page.getByText("Bestätigt. Erstelle jetzt den neuen Passkey.")).toBeInViewport();
  await create.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Auf diesem Gerät gibt es bereits einen Passkey für dich.",
  );

  // Confirmed on the old device, created on the new one.
  await add.click();
  await expect(create).toBeVisible();
  await device.remove();
  await addDevice(page);
  await create.click();
  await expect(passkeys).toHaveCount(2);
  await remove.first().click();
  await expect(page.getByText(/^Passkey entfernt\./)).toBeInViewport();
  await expect(passkeys).toHaveCount(1);

  // On a small screen the top of the page is out of sight here.
  await page.setViewportSize({ width: 360, height: 480 });
  await page.getByRole("button", { name: "Überall sonst abmelden" }).click();
  await expect(page.getByText("Du bist jetzt nur noch hier angemeldet.")).toBeInViewport();
  await page.getByRole("button", { name: "Neuen Notfallcode erstellen" }).click();
  await expect(page.getByRole("heading", { name: "Dein Notfallcode" })).toBeFocused();
});

test("without a passkey at hand, a session gives no new way in", async ({ page, browser, baseURL }, {
  project,
  retry,
}) => {
  const { device } = await join(page, await invitation(browser, baseURL), `Emil ${project.name} ${retry}`);
  await device.remove();
  await addDevice(page);
  await page.goto("/profile");
  for (const name of ["Passkey hinzufügen", "Neuen Notfallcode erstellen"]) {
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("main").getByRole("alert")).toBeInViewport();
  }
  await expect(page.getByRole("button", { name: "Neuen Passkey erstellen" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Dein Notfallcode" })).toHaveCount(0);
});

test("signing out in one tab leaves the others too", async ({ page, browser, baseURL }, { project, retry }) => {
  await join(page, await invitation(browser, baseURL), `Gina ${project.name} ${retry}`);
  await page.goto("/accounts");
  const other = await page.context().newPage();
  await other.goto("/profile");
  await expect(async () => {
    await other.getByRole("button", { name: "Abmelden", exact: true }).click({ timeout: 1000 });
    await expect(other).toHaveURL("/login", { timeout: 2000 });
  }).toPass();
  await expect(page).toHaveURL("/login");
  await page.goBack();
  await expect(page).toHaveURL("/login");
});

test("the owner removes somebody, who is signed out at once", async ({ page, browser, baseURL }, {
  project,
  retry,
}) => {
  const name = `Dora ${project.name} ${retry}`;
  await join(page, await invitation(browser, baseURL), name);
  await page.goto("/group");
  await expect(page.getByText("Nur Reto kann jemanden einladen oder entfernen.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button", { name: /entfernen|Einladung/ })).toHaveCount(0);

  const context = await browser.newContext({ storageState: FIRST_PERSON, baseURL });
  const owner = await context.newPage();
  await owner.goto("/group");
  await expect(owner.getByRole("button", { name: /^Reto.* entfernen$/ })).toHaveCount(0);
  const remove = owner.getByRole("button", { name: `${name} entfernen` });
  const dialog = owner.getByRole("dialog");
  await remove.click();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(remove).toBeEnabled();
  await remove.click();
  await dialog.getByRole("button", { name: "Entfernen" }).click();
  await expect(owner.getByText(`${name} hat keinen Zugang mehr.`)).toBeInViewport();
  await expect(remove).toHaveCount(0);
  await context.close();

  await page.reload();
  await expect(page).toHaveURL("/login");
});

// With the made-up family, where no other test needs the invitation it withdraws.
test("an invitation can be withdrawn", async ({ browser }) => {
  const context = await browser.newContext({ storageState: ANNA, baseURL: FAMILY_URL });
  const page = await context.newPage();
  const link = await invite(page, ANNA);
  // The browser may refuse to copy.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
  });
  await page.getByRole("button", { name: "Kopieren" }).click();
  await expect(page.getByText("Das Kopieren hat nicht funktioniert.")).toBeInViewport();
  await page.setViewportSize({ width: 360, height: 480 });
  await page
    .getByRole("button", { name: /^Einladung, .* zurückziehen$/ })
    .last()
    .click();
  await expect(page.getByText("Einladung zurückgezogen.")).toBeInViewport();
  expect(link).toContain("/join#");
  await context.close();
});

test("without the owner's passkey at hand, a session can't invite anybody", async ({ browser }) => {
  const context = await browser.newContext({ storageState: ANNA, baseURL: FAMILY_URL });
  const page = await context.newPage();
  await addDevice(page);
  await page.goto("/group");
  await page.getByRole("button", { name: "Einladungslink erstellen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Einladungslink", exact: true })).toHaveCount(0);
  await context.close();
});
