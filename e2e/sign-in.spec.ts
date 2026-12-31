import type { Browser } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addDevice, FIRST_PERSON, join, noteRecoveryCode } from "./people";

/** A link the first person made in their own browser. */
async function invitation(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ storageState: FIRST_PERSON, baseURL });
  const page = await context.newPage();
  await page.goto("/group");
  await page.getByRole("button", { name: "Einladungslink erstellen" }).click();
  const link = await page.getByText(/\/join#/).innerText();
  await context.close();
  return link;
}

test("a person joins with an invitation, signs out and in again", async ({ page, browser, baseURL }, { project }) => {
  const link = await invitation(browser, baseURL);
  const name = `Anna ${project.name}`;
  await join(page, link, name);
  await page.getByRole("link", { name: "Familie" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Reto" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `${name} (du)` })).toBeVisible();

  await page.getByRole("link", { name: "Profil" }).click();
  await page.getByRole("button", { name: "Abmelden", exact: true }).click();
  await expect(page).toHaveURL("/login");

  // The same link doesn't work twice.
  await page.goto(link);
  await page.getByLabel("Dein Name").fill("Eva");
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Dieser Link gilt nicht mehr. Bitte um einen neuen.",
  );

  await page.goto("/login");
  await page.getByRole("button", { name: "Mit Passkey anmelden" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Hallo ${name}`);
});

test("a lost device: the recovery code gives a new passkey", async ({ page, browser, baseURL }, { project }) => {
  const name = `Beat ${project.name}`;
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Hallo ${name}`);
});

test("a second passkey can be added, and the first removed", async ({ page, browser, baseURL }, { project }) => {
  const { device } = await join(page, await invitation(browser, baseURL), `Cleo ${project.name}`);
  await page.goto("/profile");
  const passkeys = page.getByRole("listitem").filter({ hasText: /^Passkey vom / });
  const remove = page.getByRole("button", { name: /^Passkey vom .* entfernen$/ });
  await expect(passkeys).toHaveCount(1);
  await expect(remove).toHaveCount(0);
  await page.getByRole("button", { name: "Passkey hinzufügen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Auf diesem Gerät ist schon ein Passkey für dich.",
  );

  await device.remove();
  await addDevice(page);
  await page.getByRole("button", { name: "Passkey hinzufügen" }).click();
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

test("an invitation can be withdrawn", async ({ page, browser, baseURL }, { project }) => {
  await join(page, await invitation(browser, baseURL), `Dora ${project.name}`);
  await page.goto("/group");
  await page.getByRole("button", { name: "Einladungslink erstellen" }).click();
  await expect(page.getByRole("heading", { name: "Einladungslink", exact: true })).toBeFocused();
  const link = await page.getByText(/\/join#/).innerText();
  // The browser may refuse to copy.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
  });
  await page.getByRole("button", { name: "Kopieren" }).click();
  await expect(page.getByText("Das Kopieren hat nicht geklappt.")).toBeInViewport();
  await page.setViewportSize({ width: 360, height: 480 });
  // The last in the list ends last, so it is the newest; other tests' may be open too.
  await page
    .getByRole("button", { name: /^Einladung, .* zurückziehen$/ })
    .last()
    .click();
  await expect(page.getByText("Einladung zurückgezogen.")).toBeInViewport();
  expect(link).toContain("/join#");
});
