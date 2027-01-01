import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL } from "./people";

// The made-up figures are in scripts/sample-figures.ts. Desktop and phone share them, so each changes something else.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview adds up all accounts and leads to what needs a look", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Alle Konten zusammen" })).toBeVisible();
  await expect(main.getByText(/^CHF .*\d\.\d{2}$/).first()).toBeVisible();
  await expect(main.getByText(/^Letzter Import: /)).toBeVisible();
  await page.getByRole("link", { name: /Sachen zu prüfen/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Prüfen");
});

test("an account leads to its statements and their payments, and shows a missing month", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await expect(page.getByText("Kontostand am 30. November 2026")).toBeVisible();
  await expect(page.getByText("1.–31. Oktober 2026 fehlt")).toBeVisible();
  await page.getByRole("link", { name: /1\.–30\. November 2026/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Laden an der Ecke" })).toContainText("-45.60");
  await page.getByRole("link", { name: "Zurück zum Konto" }).click();
  await expect(page.getByRole("heading", { name: "Auszüge" })).toBeVisible();
});

test("a question is answered with one click", async ({ page }, { project }) => {
  await page.goto("/check");
  const [about, answer, saved] =
    project.name === "desktop"
      ? [/Dieses Konto ist neu/, "Anna (empfohlen)", "Ändern kannst du es unter «Konten»"]
      : [/eine Kontonummer, die Pica nicht kennt/, "Ja, dasselbe (empfohlen)", "Pica kennt jetzt beide Nummern"];
  const question = page.getByRole("listitem").filter({ hasText: about });
  await question.getByRole("button", { name: answer }).click();
  await expect(page.getByRole("status").filter({ hasText: saved })).toBeInViewport();
  await expect(question).toHaveCount(0);
});

test("a file that waits says what to do, and leaves the list", async ({ page }, { project }) => {
  const [name, what] =
    project.name === "desktop" ? ["scan0001.pdf", "Die Datei ist ein Bild"] : ["Foto.jpg", "Das ist kein PDF"];
  await page.goto("/check");
  const file = page.getByRole("listitem").filter({ hasText: name });
  await expect(file).toContainText(what);
  await file.getByRole("button", { name: `«${name}» von der Liste nehmen` }).click();
  await expect(page.getByRole("status").filter({ hasText: `«${name}» ist von der Liste` })).toBeInViewport();
  await expect(file).toHaveCount(0);
});

test("an import is undone only after asking", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would undo the same one");
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 2468/ }).click();
  const statement = page.getByRole("link", { name: /Oktober 2026/ });
  const undo = page.getByRole("button", { name: "Import des Auszugs 1.–31. Oktober 2026 rückgängig machen" });
  page.once("dialog", (dialog) => void dialog.dismiss());
  await undo.click();
  await expect(statement).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await undo.click();
  await expect(page.getByRole("status").filter({ hasText: "Rückgängig gemacht." })).toBeInViewport();
  await expect(statement).toHaveCount(0);
});

test("an unknown statement is not found", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await expect(page.getByRole("heading", { name: "Auszüge" })).toBeVisible();
  for (const id of [crypto.randomUUID(), "x"]) {
    expect((await page.goto(`${page.url().split("/").slice(0, 5).join("/")}/${id}`))?.status()).toBe(404);
  }
});

test.describe("somebody who isn't the owner", () => {
  test.use({ storageState: BEAT });

  test("sees the same, and can't decide anything", async ({ page }) => {
    await page.goto("/check");
    await expect(page.getByText("Nur Anna kann hier etwas entscheiden.")).toBeVisible();
    await expect(page.getByText("Auszug Dezember.pdf")).toBeVisible();
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  });
});
