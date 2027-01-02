import { DOCUMENTS, SAMPLE_PASSWORD } from "../scripts/sample-documents.mjs";
import { expect, test } from "./fixtures";
import { useTool } from "./import-tools";
import { FIRST_PERSON } from "./people";

test.use({ storageState: FIRST_PERSON });

test("a password saved in the settings opens a protected PDF", async ({ page, request }, info) => {
  // The tests share a database.
  const label = `Musterbank ${info.project.name}`;
  await page.goto("/settings");
  await page.getByRole("link", { name: "Passwords for PDFs" }).click();
  await page.getByLabel("What is it for?").fill(label);
  const password = page.getByLabel("Password", { exact: true });
  await password.fill(SAMPLE_PASSWORD);
  await expect(password).toHaveAttribute("type", "password");
  await page.getByLabel("Show password").check();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible();
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(password).toHaveValue("");
  expect(await page.content()).not.toContain(SAMPLE_PASSWORD);

  const { ticket } = await useTool(request, "open_protected", {});
  const answer = await request.post("/api/import/open", {
    headers: { authorization: `Bearer ${ticket}`, "content-type": "application/pdf" },
    data: DOCUMENTS["locked.pdf"],
  });
  expect(await answer.json()).toMatchObject({ status: "opened", text: expect.stringContaining("4'404.90") });

  await page.getByRole("button", { name: `Delete the password for “${label}”` }).click();
  await expect(page.getByText("Deleted.")).toBeVisible();
  await expect(page.getByText(label, { exact: true })).toHaveCount(0);
});
