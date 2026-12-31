import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

export const SETUP_CODE = "made-up-setup-code";
/** Where the first person's session is kept for the other tests (`e2e/first-person.spec.ts`). */
export const FIRST_PERSON = "test-results/first-person.json";

/** The second server, with the made-up family (`scripts/sample-family.ts`), and where its sessions are kept. */
export const FAMILY_URL = "http://localhost:3201";
export const ANNA = "test-results/anna.json";
/** Not the owner. */
export const BEAT = "test-results/beat.json";

/** A device like a phone with a fingerprint reader, which approves every passkey prompt. */
export async function addDevice(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { remove: () => cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId }) };
}

/** Confirms the code shown once and returns it. */
export async function noteRecoveryCode(page: Page): Promise<string> {
  await expect(page.getByRole("heading", { name: "Dein Notfallcode" })).toBeFocused();
  const code = await page.getByText(/^([A-Z2-9]{4}-){4}[A-Z2-9]{4}$/).innerText();
  await page.getByRole("link", { name: "Ich habe ihn aufgeschrieben" }).click();
  return code;
}

/** Follows an invitation link on a new device. */
export async function join(page: Page, link: string, name: string) {
  const device = await addDevice(page);
  await page.goto(link);
  await page.getByLabel("Dein Name").fill(name);
  await page.getByRole("button", { name: "Passkey erstellen" }).click();
  const recoveryCode = await noteRecoveryCode(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Hallo ${name}`);
  return { device, recoveryCode };
}
