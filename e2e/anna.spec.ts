import { SAMPLE_RECOVERY_CODE } from "../scripts/sample-code";
import { expect, test } from "./fixtures";
import { addDevice, ANNA, FAMILY_URL, noteRecoveryCode } from "./people";

test.use({ baseURL: FAMILY_URL });

// Runs before all other tests, as the code works once.
test("Anna signs in with the made-up family's code", async ({ page, context }) => {
  await addDevice(page);
  await page.goto("/recover");
  await page.getByLabel("Notfallcode", { exact: true }).fill(SAMPLE_RECOVERY_CODE);
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  await noteRecoveryCode(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hallo Anna");
  await context.storageState({ path: ANNA });
});
