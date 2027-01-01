import { expect, test } from "./fixtures";
import { addDevice, FIRST_PERSON, noteRecoveryCode, SETUP_CODE } from "./people";

// Runs before all other tests: the database is empty, and only once can somebody be the first.
test("the first person signs up with the setup code", async ({ page, context }) => {
  const device = await addDevice(page);
  await page.goto("/");
  await expect(page).toHaveURL("/setup");
  await page.getByLabel("Einrichtungscode").fill("wrong");
  await page.getByLabel("Dein Name").fill("Reto");
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Der Einrichtungscode stimmt nicht.");
  await page.getByLabel("Einrichtungscode").fill(SETUP_CODE);
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  await noteRecoveryCode(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Willkommen, Reto");
  await page.goto("/setup");
  await expect(page).toHaveURL("/");
  await context.storageState({ path: FIRST_PERSON });
  await device.keepPasskey(FIRST_PERSON);
});
