import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up properties are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to the properties, and one shows each person's part", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Immobilien");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immobilien");
  await expect(page.getByRole("link", { name: /Wohnung in den Bergen/ })).toContainText("Noch kein Wert");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wohnung am See");
  await expect(page.getByText("Musterweg 1, 8000 Musterstadt")).toBeVisible();
  const item = (text: string) => page.getByRole("listitem").filter({ hasText: text });
  await expect(page.getByRole("definition").filter({ hasText: "CHF 450'000.00" })).toBeVisible();
  await expect(page.getByRole("link", { name: /·· 8888/ })).toContainText("Für diese Immobilie: CHF -450'000.00");
  await expect(item("Anna").first()).toContainText(/50 %.*CHF 225'000\.00/);
  await expect(item("15. Oktober 2025")).toContainText(/Schätzung der Bank.*CHF 900'000\.00/);
});

test("a property is added, gets a value and is deleted", async ({ page }, { project }) => {
  const name = `Parkplatz ${project.name}`;
  await page.goto("/properties");
  await page.getByText("Immobilie hinzufügen").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("combobox", { name: "Art" }).selectOption("Tiefgaragenplatz");
  await page.getByLabel("Adresse (freiwillig)").fill("Musterweg 2");
  await page.getByLabel("Gehört euch seit").fill("2020-03-01");
  // All of it somebody else's, so that the family's totals in other tests stay the same.
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person ausserhalb der Familie");
  await page.getByRole("textbox", { name: "Name der Person" }).fill(`Frieda ${project.name}`);
  const share = page.getByRole("textbox", { name: "Anteil" });
  await share.fill("50 %");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Alle Anteile zusammen müssen 100 % ergeben.")).toBeVisible();
  await share.fill("1/1");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByText("Tiefgaragenplatz · Schweiz")).toContainText("Musterweg 2");
  await expect(page.getByText("Trage einen Wert ein.", { exact: false })).toBeVisible();
  await page.getByLabel("Wert in CHF").fill("650'000");
  const valueForm = page.locator("form").filter({ has: page.getByLabel("Wert in CHF") });
  await valueForm.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("definition")).toHaveText("CHF 650'000.00");
  await expect(page.getByRole("listitem").filter({ hasText: "Frieda" })).toContainText("Nicht in der Familie");

  await page.getByRole("button", { name: "Immobilie löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immobilien");
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});

test("a property shows what is left of its rent, and what is missing", async ({ page }) => {
  await page.goto("/properties");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  const row = (term: string) => page.locator("dl > div").filter({ has: page.getByText(term, { exact: true }) });
  await expect(row("Miete")).toContainText("CHF 9'000.00");
  await expect(row("Kosten")).toContainText("CHF -1'100.00");
  // Two of the three months of the notice, and nine tenths of them, by the value of the flat and its space.
  await expect(row("Hypothekarzins")).toContainText("CHF -932.40");
  await expect(row("Was übrig bleibt")).toContainText("CHF 6'967.60");
  await expect(page.getByText(/keinen Auszug für: 1\.–30\. September 2026/)).toBeVisible();
  await expect(page.getByText(/keine Abrechnung für: 1\. Dezember 2025/)).toBeVisible();
  await page.getByText("Zugeordnete Zahlungen (6)").click();
  await page
    .getByRole("link", { name: /Petra Beispiel/ })
    .first()
    .click();
  // One rent for both. It can't be for work, so nothing offers that.
  const payment = page.getByRole("listitem").filter({ hasText: "Petra Beispiel" });
  await expect(payment.getByRole("link", { name: "Wohnung am See" })).toBeVisible();
  await expect(payment.getByRole("link", { name: "Parkplatz am See" })).toBeVisible();
  await payment.getByRole("button", { name: /Kategorie von/ }).click();
  await expect(payment.getByRole("combobox", { name: "Immobilie" })).toHaveValue("several");
  await expect(payment.getByLabel("Teil für «Parkplatz am See»")).toHaveValue("150.00");
  await expect(payment.getByRole("button", { name: /Firmenspesen/ })).toHaveCount(0);
});

test("a payment is assigned to a property and taken off it, and a year is added", async ({ page }, { project }) => {
  const name = `Miethaus ${project.name}`;
  // One for each, as both run at the same time.
  const payee = project.name === "desktop" ? "Sanitär Beispiel" : "Maler Beispiel";
  await page.goto("/properties");
  await page.getByText("Immobilie hinzufügen").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByLabel("Gehört euch seit").fill("2020-03-01");
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person ausserhalb der Familie");
  await page.getByRole("textbox", { name: "Name der Person" }).fill(`Gerda ${project.name}`);
  await page.getByRole("textbox", { name: "Anteil" }).fill("1/1");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  await page.getByText("Jahr eintragen").click();
  const years = page.locator("section").filter({ has: page.getByRole("heading", { name: "Angaben pro Jahr" }) });
  await years.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gib mindestens einen Betrag ein.")).toBeVisible();
  await years.getByLabel("Jahr", { exact: true }).fill("2025");
  await years.getByLabel("Nebenkosten, in CHF").fill("3'200.50");
  await years.getByRole("button", { name: "Speichern" }).click();
  await expect(years.getByRole("definition")).toHaveText("CHF 3'200.50");
  // One more figure for the same year keeps the first.
  await years.getByLabel("Jahr", { exact: true }).fill("2024");
  await years.getByLabel("Jahr", { exact: true }).fill("2025");
  await years.getByLabel("Eigenmietwert, in CHF").fill("18600");
  await years.getByRole("button", { name: "Speichern" }).click();
  await expect(years.getByRole("definition")).toHaveText(["CHF 3'200.50", "CHF 18'600.00"]);

  await page.getByRole("button", { name: `Zuordnen: «${payee}»` }).click();
  await expect(page.getByText(`Gilt für alle Zahlungen mit «${payee}».`, { exact: false })).toBeVisible();
  await page.getByText("Zugeordnete Zahlungen (1)").click();
  await page.getByRole("link", { name: payee }).click();
  const payment = page.getByRole("listitem").filter({ hasText: payee });
  await expect(payment.getByRole("link", { name })).toBeVisible();
  await payment.getByRole("button", { name: /Kategorie von/ }).click();
  await payment.getByRole("combobox", { name: "Immobilie" }).selectOption("Keine");
  await payment.getByRole("button", { name: /^Immobilie speichern/ }).click();
  await expect(payment.getByRole("link", { name })).toHaveCount(0);

  await payment.getByRole("combobox", { name: "Immobilie" }).selectOption("Mehrere");
  await payment.getByLabel(`Teil für «${name}»`).fill("100");
  await payment.getByRole("button", { name: /^Immobilie speichern/ }).click();
  await expect(
    payment.getByText("Gib für mindestens zwei Immobilien einen Betrag ein", { exact: false }),
  ).toBeVisible();

  // Deleting the property would do, but "none" stays and would hide the payment from the next run.
  await payment.getByRole("combobox", { name: "Immobilie" }).selectOption(name);
  await payment.getByRole("button", { name: /^Immobilie speichern/ }).click();
  await payment.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Immobilie löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immobilien");
});

test("a property shows who rents it, and earlier tenants on request", async ({ page }) => {
  await page.goto("/properties");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  const tenancy = page.getByRole("article").filter({ hasText: "Petra Beispiel" });
  await expect(tenancy).toContainText("Seit 1. April 2022");
  await expect(tenancy.getByText("Zusammen pro Monat").locator("..")).toContainText("CHF 2'400.00");
  await expect(tenancy.getByText("Vereinbart", { exact: true }).locator("..")).toContainText("CHF 6'000.00");
  // 2'050.00 by an index that rose from 107.0 to 109.5.
  await expect(tenancy.getByText("Nettomiete nach Index", { exact: false }).locator("..")).toContainText("2'097.89");
  await expect(tenancy.getByText("Mehr als heute").locator("..")).toContainText("47.89");
  const earlier = page.getByRole("heading", { name: "Fritz Muster" });
  await expect(earlier).toBeHidden();
  await page.getByText("Frühere Mietverhältnisse anzeigen (1)").click();
  await expect(earlier).toBeVisible();
});

test("a tenancy is added, gets a new rent, and ends", async ({ page }, { project }) => {
  const name = `Mietwohnung ${project.name}`;
  const tenant = `Gustav ${project.name}`;
  await page.goto("/properties");
  await page.getByText("Immobilie hinzufügen").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByLabel("Gehört euch seit").fill("2020-03-01");
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person ausserhalb der Familie");
  await page.getByRole("textbox", { name: "Name der Person" }).fill(`Hanna ${project.name}`);
  await page.getByRole("textbox", { name: "Anteil" }).fill("1/1");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  await page.getByText("Mietverhältnis eintragen").click();
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Mietverhältnisse" }) });
  await section.getByLabel("Mietpartei").fill(tenant);
  await section.getByLabel("E-Mail (freiwillig)").fill("gustav@example.com");
  await section.getByLabel("Beginn").fill("2024-05-01");
  await section.getByLabel("Nettomiete pro Monat, in CHF").fill("viel");
  await section.getByRole("button", { name: "Speichern" }).click();
  await expect(section.getByText("Gib jede Miete als Zahl ein", { exact: false })).toBeVisible();
  await section.getByLabel("Nettomiete pro Monat, in CHF").fill("1'500");
  await section.getByRole("button", { name: "Speichern" }).click();
  const tenancy = page.getByRole("article").filter({ has: page.getByRole("heading", { name: tenant }) });
  await expect(tenancy).toContainText("Seit 1. Mai 2024");

  await tenancy.getByText(`Mieten von «${tenant}»`).click();
  await tenancy.getByLabel("Gilt ab").fill("2025-05-01");
  await tenancy.getByLabel("Nettomiete pro Monat, in CHF").fill("1'560");
  await tenancy.getByLabel("Die Nettomiete ist eine Indexmiete").check();
  await tenancy.getByLabel("Monat des Indexes", { exact: false }).fill("8.2024");
  await tenancy.getByRole("button", { name: "Miete speichern" }).click();
  await expect(tenancy.getByText("Mehr als heute").locator("..")).toContainText("36.44");
  await expect(tenancy.getByText("Zusammen pro Monat").locator("..")).toContainText("CHF 1'560.00");
  await tenancy.getByText(`Kautionskonto von «${tenant}»`).click();
  await tenancy.getByLabel("Vereinbarte Kaution, in CHF").fill("4'500");
  await tenancy.getByRole("button", { name: "Kaution speichern" }).click();
  await expect(tenancy.getByText("Die Kaution ist noch nicht einbezahlt.")).toBeVisible();

  await tenancy.getByText(`Angaben von «${tenant}» ändern`).click();
  await tenancy.getByLabel("Ende (leer, solange offen)").fill("2025-12-31");
  await tenancy.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Frühere Mietverhältnisse anzeigen (1)")).toBeVisible();

  // "Prüfen" asks whether the contact can be deleted.
  const question = page.getByRole("listitem").filter({ hasText: `Das Mietverhältnis mit ${tenant}` });
  await page.goto("/check");
  await question.getByRole("button", { name: "Ja, Telefon und E-Mail löschen" }).click();
  await expect(page.getByText("Telefon und E-Mail sind gelöscht.")).toBeVisible();
  await expect(question).toHaveCount(0);

  await page.goto("/properties");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.getByRole("button", { name: "Immobilie löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immobilien");
});

test("a property has contacts and documents", async ({ page }, { project }) => {
  await page.goto("/properties");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  await expect(page.getByRole("link", { name: "verwaltung@example.com" })).toBeVisible();
  const papers = page.locator("section").filter({ has: page.getByRole("heading", { name: "Dokumente" }) });
  await expect(papers.getByRole("link", { name: /Mietvertrag/ })).toBeVisible();
  const invoice = "2026-10-12 Beispiel AG Rechnung.pdf";
  // Desktop and phone share the family's data.
  if (project.name === "desktop") {
    await papers.getByLabel("Dokument zuordnen").selectOption(invoice);
    await papers.getByRole("button", { name: "Speichern" }).click();
    await expect(papers.getByRole("link", { name: invoice })).toBeVisible();
    await papers.getByRole("button", { name: `«${invoice}» nicht mehr zuordnen` }).click();
    await expect(papers.getByText("Das Dokument bleibt in OneDrive.", { exact: false })).toBeVisible();
  }

  const name = `Makler ${project.name}`;
  await page.getByText("Kontakt hinzufügen").click();
  const contacts = page.locator("section").filter({ has: page.getByRole("heading", { name: "Kontakte" }) });
  const form = contacts.locator("form").last();
  await form.getByLabel("Aufgabe").selectOption("Mietervermittlung");
  await form.getByLabel("Name der Person oder Firma").fill(name);
  await form.getByRole("button", { name: "Speichern" }).click();
  const contact = page.getByRole("article").filter({ has: page.getByRole("heading", { name }) });
  await expect(contact).toContainText("Mietervermittlung");
  await contact.getByText(`Kontakt «${name}» ändern`).click();
  await contact.getByRole("button", { name: "Kontakt löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(contact).toBeHidden();
});
