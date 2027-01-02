import { DOCUMENTS, SAMPLE_PASSWORD } from "../scripts/sample-documents.mjs";
import { expect, test } from "./fixtures";
import { useTool } from "./import-tools";
import { FIRST_PERSON } from "./people";

test.use({ storageState: FIRST_PERSON });

test("a password saved in the settings opens a protected PDF", async ({ page, request }, info) => {
  // The tests share a database.
  const label = `Musterbank ${info.project.name}`;
  await page.goto("/settings");
  await page.getByRole("link", { name: "Passwörter für PDFs" }).click();
  await page.getByLabel("Wofür ist es?").fill(label);
  const password = page.getByLabel("Passwort", { exact: true });
  await password.fill(SAMPLE_PASSWORD);
  await expect(password).toHaveAttribute("type", "password");
  await page.getByLabel("Passwort anzeigen").check();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page.getByText(/^Gespeichert/)).toBeVisible();
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(password).toHaveValue("");
  expect(await page.content()).not.toContain(SAMPLE_PASSWORD);

  const { ticket } = await useTool(request, "open_protected", {});
  const answer = await request.post("/api/import/open", {
    headers: { authorization: `Bearer ${ticket}`, "content-type": "application/pdf" },
    data: DOCUMENTS["locked.pdf"],
  });
  expect(await answer.json()).toMatchObject({ status: "opened", text: expect.stringContaining("4'404.90") });

  await page.getByRole("button", { name: `Passwort für «${label}» löschen` }).click();
  await expect(page.getByText("Gelöscht.")).toBeVisible();
  await expect(page.getByText(label, { exact: true })).toHaveCount(0);
});
