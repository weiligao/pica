import type { Browser } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addDevice, ANNA, FAMILY_URL, FIRST_PERSON, invite, join, noteRecoveryCode, openFromMenu } from "./people";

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
  await openFromMenu(page, "Settings");
  await expect(page.getByRole("listitem").filter({ hasText: "Reto" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `${name} (you)` })).toBeVisible();

  await openFromMenu(page, "Profile");
  // Again if the first click came before the page's code was ready.
  await expect(async () => {
    await page.getByRole("button", { name: "Sign out", exact: true }).click({ timeout: 1000 });
    await expect(page).toHaveURL("/login", { timeout: 2000 });
  }).toPass();

  // The same link doesn't work twice.
  await page.goto(link);
  await page.getByLabel("Your name").fill("Eva");
  await page.getByRole("button", { name: "Create passkey" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "This link is no longer valid. Ask for a new one.",
  );

  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Welcome, ${name}`);
});

test("a lost device: the recovery code gives a new passkey", async ({ page, browser, baseURL }, { project, retry }) => {
  const name = `Beat ${project.name} ${retry}`;
  const { device, recoveryCode } = await join(page, await invitation(browser, baseURL), name);
  await device.remove();
  await page.context().clearCookies();
  await addDevice(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await expect(page.getByRole("main").getByRole("alert")).not.toBeEmpty();
  await page.getByRole("link", { name: /recovery code/ }).click();
  await page.getByLabel("Recovery code", { exact: true }).fill(recoveryCode.toLowerCase());
  await page.getByRole("button", { name: "Create passkey" }).click();
  expect(await noteRecoveryCode(page)).not.toBe(recoveryCode);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Welcome, ${name}`);
});

test("a second passkey can be added, and the first removed", async ({ page, browser, baseURL }, { project, retry }) => {
  const { device } = await join(page, await invitation(browser, baseURL), `Cleo ${project.name} ${retry}`);
  await page.goto("/profile");
  const passkeys = page.getByRole("listitem").filter({ hasText: /^Passkey of / });
  const remove = page.getByRole("button", { name: /^Remove the passkey of / });
  await expect(passkeys).toHaveCount(1);
  await expect(remove).toHaveCount(0);
  const add = page.getByRole("button", { name: "Add passkey" });
  const create = page.getByRole("button", { name: "Create new passkey" });
  await add.click();
  await expect(page.getByText("Confirmed. Now create the new passkey.")).toBeInViewport();
  await create.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "There is already a passkey for you on this device.",
  );

  // Confirmed on the old device, created on the new one.
  await add.click();
  await expect(create).toBeVisible();
  await device.remove();
  await addDevice(page);
  await create.click();
  await expect(passkeys).toHaveCount(2);
  await remove.first().click();
  await expect(page.getByText(/^Passkey removed\./)).toBeInViewport();
  await expect(passkeys).toHaveCount(1);

  // On a small screen the top of the page is out of sight here.
  await page.setViewportSize({ width: 360, height: 480 });
  await page.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(page.getByText("You are now only signed in here.")).toBeInViewport();
  await page.getByRole("button", { name: "Create new recovery code" }).click();
  await expect(page.getByRole("heading", { name: "Your recovery code" })).toBeFocused();
});

test("without a passkey at hand, a session gives no new way in", async ({ page, browser, baseURL }, {
  project,
  retry,
}) => {
  const { device } = await join(page, await invitation(browser, baseURL), `Emil ${project.name} ${retry}`);
  await device.remove();
  await addDevice(page);
  await page.goto("/profile");
  for (const name of ["Add passkey", "Create new recovery code"]) {
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("main").getByRole("alert")).toBeInViewport();
  }
  await expect(page.getByRole("button", { name: "Create new passkey" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your recovery code" })).toHaveCount(0);
});

test("signing out in one tab leaves the others too", async ({ page, browser, baseURL }, { project, retry }) => {
  await join(page, await invitation(browser, baseURL), `Gina ${project.name} ${retry}`);
  await page.goto("/accounts");
  const other = await page.context().newPage();
  await other.goto("/profile");
  await expect(async () => {
    await other.getByRole("button", { name: "Sign out", exact: true }).click({ timeout: 1000 });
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
  await page.goto("/settings");
  await expect(page.getByText("Only Reto can invite or remove somebody.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button", { name: /remove|invitation/i })).toHaveCount(0);

  const context = await browser.newContext({ storageState: FIRST_PERSON, baseURL });
  const owner = await context.newPage();
  await owner.goto("/settings");
  await expect(owner.getByRole("button", { name: /^Remove Reto/ })).toHaveCount(0);
  const remove = owner.getByRole("button", { name: `Remove ${name}` });
  const dialog = owner.getByRole("dialog");
  await remove.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(remove).toBeEnabled();
  await remove.click();
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(owner.getByText(`${name} no longer has access.`)).toBeInViewport();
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
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Copying didn't work.")).toBeInViewport();
  await page.setViewportSize({ width: 360, height: 480 });
  await page
    .getByRole("button", { name: /^Withdraw the invitation/ })
    .last()
    .click();
  await expect(page.getByText("Invitation withdrawn.")).toBeInViewport();
  expect(link).toContain("/join#");
  await context.close();
});

test("without the owner's passkey at hand, a session can't invite anybody", async ({ browser }) => {
  const context = await browser.newContext({ storageState: ANNA, baseURL: FAMILY_URL });
  const page = await context.newPage();
  await addDevice(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Create invitation link" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Invitation link", exact: true })).toHaveCount(0);
  await context.close();
});
