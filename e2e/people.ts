import { readFile, writeFile } from "node:fs/promises";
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
  return {
    remove: () => cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId }),
    /** Keeps its passkey for `invite`, in other browsers of the same person. */
    keepPasskey: async (session: string) => {
      const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
      await writeFile(passkeyOf(session), JSON.stringify(credentials[0]));
    },
    usePasskey: async (session: string) => {
      const credential = JSON.parse(await readFile(passkeyOf(session), "utf8")) as { credentialId: string };
      await cdp.send("WebAuthn.clearCredentials", { authenticatorId });
      await cdp.send("WebAuthn.addCredential", {
        authenticatorId,
        // Each use must count higher than the last, also one in a test that runs at the same time.
        credential: { ...credential, signCount: Math.floor((Date.now() - Date.UTC(2026, 0)) / 100) } as never,
      });
    },
  };
}
const passkeyOf = (session: string) => session.replace(".json", "-passkey.json");

/** Makes an invitation link on `/settings`, signed in with `session`, whose passkey was kept. */
export async function invite(page: Page, session: string) {
  const device = await addDevice(page);
  await page.goto("/settings");
  const title = page.getByRole("heading", { name: "Einladungslink", exact: true });
  // Again if another test used the passkey in the same moment.
  await expect(async () => {
    await device.usePasskey(session);
    await page.getByRole("button", { name: "Einladungslink erstellen" }).click({ timeout: 1000 });
    await expect(title).toBeFocused({ timeout: 3000 });
  }).toPass();
  return page.getByText(/\/join#/).innerText();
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Willkommen, ${name}`);
  return { device, recoveryCode };
}

/** Opens a page from the menu, on a phone behind its button if it isn't in the bar. */
export async function openFromMenu(page: Page, name: string | RegExp) {
  const menu = page.getByRole("navigation", { name: "Hauptmenü" });
  const link = menu.getByRole("link", { name, exact: true }).first();
  const button = menu.getByRole("button", { name: "Menü" });
  if ((await button.isVisible()) && !(await link.isVisible())) {
    await button.click();
  }
  await link.click();
}
