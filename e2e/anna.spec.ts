import { SAMPLE_CODES } from "../scripts/sample-code";
import { expect, test } from "./fixtures";
import { addDevice, ANNA, BEAT, FAMILY_URL, noteRecoveryCode } from "./people";

test.use({ baseURL: FAMILY_URL });

// Runs before all other tests, as each code works once.
for (const [name, code, path] of [
  ["Anna", SAMPLE_CODES.anna, ANNA],
  ["Beat", SAMPLE_CODES.beat, BEAT],
] as const) {
  test(`${name} signs in with a code of the made-up family`, async ({ page, context }) => {
    const device = await addDevice(page);
    await page.goto("/recover");
    await page.getByLabel("Recovery code", { exact: true }).fill(code);
    await page.getByRole("button", { name: "Create passkey" }).click();
    await noteRecoveryCode(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Welcome, ${name}`);
    await context.storageState({ path });
    await device.keepPasskey(path);
  });
}
