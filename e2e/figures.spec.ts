import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL, openFromMenu } from "./people";

// The made-up figures are in scripts/sample-figures.ts. Desktop and phone share them, so each changes something else.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview adds up all accounts and leads to what needs a look", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Alles zusammen" })).toBeVisible();
  await expect(main.getByText(/^CHF .*\d\.\d{2}$/).first()).toBeVisible();
  await expect(main.getByText(/^Letzter Import: /)).toBeVisible();
  await page.getByRole("link", { name: /Punkte zu prüfen/ }).click();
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

test("a depot shows what it earned and cost, and what was bought and sold", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 9753/ }).click();
  const returns = page.locator("section").filter({ has: page.getByRole("heading", { name: "Rendite und Kosten" }) });
  await expect(returns.getByText("31. Dezember 2024 – 30. November 2026")).toBeVisible();
  await expect(returns.getByText(/\s%\spro Jahr$/).first()).toBeVisible();
  await returns.getByLabel("Zeitraum").selectOption("2026");
  await expect(returns.getByText("31. Dezember 2025 – 30. November 2026")).toBeVisible();
  await expect(returns.getByText("Kosten CHF 111.25")).toBeVisible();
  await expect(returns.getByText("Gewinn je Anlage")).toBeHidden();
  await returns.locator("summary").first().click();
  await expect(returns.getByText("Gewinn je Anlage")).toBeVisible();
  await returns.getByText("Käufe, Verkäufe und Dividenden").click();
  const sale = returns.getByRole("listitem").filter({ hasText: "Verkauf, 21. September 2026" });
  await expect(sale).toContainText("30 Anteile zu CHF 116.00");
  await sale.getByRole("link", { name: /Zum Dokument/ }).click();
  await page.getByRole("link", { name: "Depot ansehen" }).click();
  await expect(page.getByRole("heading", { name: "Rendite und Kosten" })).toBeVisible();
});

test("a depot and a Säule 3a in funds show what they hold", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 9753/ }).click();
  await expect(page.getByText("Wert am 30. November 2026").first()).toBeVisible();
  const worth = page.getByRole("region", { name: "Wert im Verlauf" });
  await expect(worth.getByRole("radio")).toHaveCount(5);
  await worth.getByRole("radio", { name: /^31. August 2026/ }).focus();
  await page.keyboard.press("Space");
  await expect(worth.getByRole("paragraph")).toHaveText("31. August 2026: CHF 17'250.00");
  await expect(worth.getByText(/unterbrochen/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Zahlungen dieses Kontos" })).toHaveCount(0);
  const positions = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Anlagen" }) })
    .getByRole("listitem");
  await expect(positions.first()).toContainText("120 Anteile zu CHF 101.20");
  await expect(positions.filter({ hasText: "Musterstadt" })).toContainText("CHF 5'000 zu 98.5 %");
  await expect(positions.filter({ hasText: "Nicht mitgezählt" })).toContainText("·· 1234");
  await expect(page.getByRole("link", { name: /Beschreibung auf justetf\.com/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /justetf\.com ?: Sample ETF North America/ })).toHaveAttribute(
    "href",
    "https://www.justetf.com/de/etf-profile.html?isin=IE00SAMPLE04",
  );
  await page.getByRole("link", { name: /30\. November 2026/ }).click();
  await expect(page.getByText("Gesamtwert")).toBeVisible();
  await expect(page.getByText("CHF 18'500.00")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Zahlungen" })).toHaveCount(0);

  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 7531/ }).click();
  await expect(positions.first()).toContainText("45.123 Anteile zu CHF 200.50");
});

test("a pension fund shows what it is worth and the pension it expects, and asks to compare it", async ({ page }) => {
  await page.goto("/check");
  const question = page.getByRole("listitem").filter({ hasText: "·· 4711" });
  await expect(question).toContainText("zeigt nicht, wie der Wert zustande kommt");
  await expect(question).toContainText("CHF 85'000.00");
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 4711/ }).click();
  await page.getByRole("button", { name: "Wert am 30. November 2026" }).click();
  await expect(page.getByText(/Das ist die Austrittsleistung/)).toBeVisible();
  const chart = page.getByRole("region", { name: /^Rente pro Monat/ });
  await expect(chart.getByText("* Ordentliches Rentenalter laut Dokument")).toBeVisible();
  await expect(chart.getByRole("radio", { name: /^Mit 65 Jahren\*: CHF 2'100\.00/ })).toBeChecked();
  // The chart scrolls to where the mouse rests, and pointing at an age shows it instead of the chosen one.
  await page.mouse.move(0, 0);
  await chart.getByRole("radio", { name: /^Mit 62 Jahren/ }).press("Space");
  await expect(chart.getByText("CHF 300.00 weniger als im ordentlichen Rentenalter")).toBeVisible();
  await expect(chart.getByText("Oder statt der Rente einmalig CHF 412'000.00")).toBeVisible();
  const expected = page.getByRole("listitem").filter({ hasText: "Mit 65 Jahren" });
  await page.getByText("Alle Angaben als Liste").click();
  await expect(expected).toContainText("CHF 2'100.00 pro Monat");
  await expect(expected).toContainText("Kapital: CHF 465'000.00");
  await expect(page.getByRole("heading", { name: "Wert im Verlauf" })).toBeVisible();
  await page.getByRole("link", { name: /30\. November 2026/ }).click();
  await expect(page.getByRole("link", { name: "Zurück zum Konto" })).toBeVisible();
  await expect(page.getByText("Einbezahlt")).toBeVisible();
  await expect(chart).toBeVisible();
  await expect(page.getByRole("heading", { name: "Zahlungen" })).toHaveCount(0);
});

test("a life insurance shows each of its insurer's forecasts, the most cautious first", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8080/ }).click();
  await expect(page.locator("section").filter({ hasText: "So setzt sich der Wert zusammen" })).toContainText(
    /Rückkaufswert.*12'300\.00.*Überschuss.*200\.00/,
  );
  await expect(page.getByRole("listitem").filter({ hasText: "Mit 65 Jahren" })).toHaveText([
    /Garantiert.*0\.5 %.*38'500\.00/,
    /Vorsichtig geschätzt.*1 %.*41'000\.00/,
    /Mittlere Schätzung.*2 %.*46'500\.00/,
    /Optimistisch geschätzt.*3\.5 %.*56'000\.00/,
  ]);
});

test("a mortgage shows the debt, its interest and who owes it, and counts only with its property", async ({ page }) => {
  await page.goto("/check");
  await expect(page.getByRole("listitem").filter({ hasText: "·· 8888" })).toContainText("CHF -500'000.00");
  await page.goto("/");
  await expect(page.getByRole("definition").filter({ hasText: "CHF -300'000.00" })).toBeVisible();
  await expect(page.getByText("CHF 678'251.30")).toBeVisible();
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8899/ }).click();
  await page.getByRole("button", { name: "Offene Schuld am 30. November 2026" }).click();
  await expect(page.getByText(/Eine Hypothek zählt erst in den Summen/)).toBeVisible();
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8888/ }).click();
  await expect(page.getByRole("link", { name: /Wohnung am See/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Parkplatz am See/ })).toBeVisible();
  await expect(page.getByText("1.25 % pro Jahr")).toBeVisible();
  await expect(page.getByText("31. März 2030")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Beat Muster" })).toContainText("50 % CHF 250'000.00");
  await page.getByRole("link", { name: /30\. November 2026/ }).click();
  await expect(page.getByText("CHF 4'062.50")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Zahlungen" })).toHaveCount(0);
});

test("a mortgage shows what was paid back and what its plan leads to, and a plan can be added", async ({ page }, {
  project,
}) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8888/ }).click();
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Amortisation" }) });
  await expect(section.getByText("Bisher zurückbezahlt")).toBeVisible();
  await expect(section.getByRole("definition").first()).toHaveText("CHF 2'500.00");
  await section.getByText("Alle Rückzahlungen").click();
  await expect(section.getByText("Zwischen 31. August 2026 und 30. November 2026")).toBeVisible();
  const chart = page.getByRole("region", { name: "Offene Schuld im Verlauf" });
  await chart
    .locator("label")
    .filter({ hasText: /31\. Dezember 2027/ })
    .click();
  await expect(chart).toContainText("31. Dezember 2027: CHF -487'500.00Nach Plan erwartet");

  // Each its own, as both use the same data.
  const year = project.name === "desktop" ? "2035" : "2036";
  await section.getByRole("button", { name: "Rückzahlung planen" }).click();
  await section.getByLabel("Wie zahlst du zurück?").selectOption("payment");
  await expect(section.getByLabel("Zinssatz pro Jahr in %")).toHaveValue("1.25");
  await expect(section.getByLabel("Ende des festen Zinssatzes")).toHaveValue("2030-03-31");
  await section.getByLabel("Zins und Rückzahlung zusammen in CHF").fill("viel");
  await section.getByLabel("Erste Zahlung").fill(`${year}-01-31`);
  await section.getByLabel("Ende des festen Zinssatzes").fill(`${year}-12-31`);
  await section.getByRole("button", { name: "Speichern" }).click();
  await expect(section.getByText("nur mit Ziffern")).toBeVisible();
  await section.getByLabel("Zins und Rückzahlung zusammen in CHF").fill("1'500");
  await section.getByRole("button", { name: "Speichern" }).click();
  await expect(section.getByText("Gespeichert.")).toBeVisible();
  const added = section.getByRole("listitem").filter({ hasText: `31. Januar ${year}` });
  await expect(added).toContainText("CHF 1'500.00 pro Monat, mit 1.25 % Zins");
  await added.getByRole("button").click();
  await page.getByRole("dialog").getByRole("button", { name: "Entfernen" }).click();
  await expect(added).toHaveCount(0);
});

test("a SARON mortgage shows the bank's margin, and a single repayment can be planned", async ({ page }, {
  project,
}) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8899/ }).click();
  const row = (term: string) => page.locator("dl > div").filter({ hasText: term });
  await expect(row("Art des Zinssatzes").getByRole("definition")).toHaveText("SARON");
  await expect(row("Davon Marge der Bank").getByRole("definition")).toHaveText("0.85 % pro Jahr");

  // Each its own, as both use the same data.
  const year = project.name === "desktop" ? "2028" : "2029";
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Amortisation" }) });
  await expect(section.getByText("CHF 20'000.00 einmalig")).toBeVisible();
  await section.getByRole("button", { name: "Rückzahlung planen" }).click();
  await section.getByLabel("Wie zahlst du zurück?").selectOption("once");
  await expect(section.getByLabel("Wie oft?")).toHaveCount(0);
  await section.getByLabel("Rückzahlung in CHF").fill("15'000");
  await section.getByLabel("Tag der Rückzahlung").fill(`${year}-05-31`);
  await section.getByRole("button", { name: "Speichern" }).click();
  const added = section.getByRole("listitem").filter({ hasText: `31. Mai ${year}` });
  await expect(added).toContainText("CHF 15'000.00 einmalig");
  await added.getByRole("button").click();
  await page.getByRole("dialog").getByRole("button", { name: "Entfernen" }).click();
  await expect(added).toHaveCount(0);
});

test("documents are found by name, and listed by year", async ({ page }) => {
  await page.goto("/documents");
  const sections = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(sections.first()).toHaveText("Warten auf deine Prüfung");
  await expect(page.getByRole("heading", { name: "2026", exact: true })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Suche im Namen" });
  await search.fill("8888 others");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(sections).toHaveText(["2026"]);
  await search.fill("gibt es nicht");
  await expect(page.getByText("Kein Dokument gefunden.")).toBeVisible();
});

test("one document with two mortgages leads to both, and its undo says so", async ({ page }) => {
  await page.goto("/documents");
  await page.getByRole("link", { name: /Mortgage 8888 CHF and others/ }).click();
  await expect(page.getByRole("link", { name: /·· 88\d\d ansehen/ })).toHaveCount(2);
  await page.getByRole("link", { name: /·· 8899 ansehen/ }).click();
  await page.getByRole("button", { name: "Import rückgängig machen" }).click();
  await expect(page.getByRole("dialog")).toContainText("Die Zahlen aller Konten daraus verschwinden");
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
});

test("the class of an investment is corrected, and counts in the spread", async ({ page }, { project }) => {
  // Each its own, as both use the same data.
  const [name, chosen, part] =
    project.name === "desktop"
      ? ["Sample ETF North America", "Rohstoffe, zum Beispiel Gold", "CHF 942.40"]
      : ["1.5% Musterstadt 2031", "Andere Anlage", "CHF 4'937.50"];
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 9753/ }).click();
  const position = page.getByRole("listitem").filter({ hasText: name });
  const button = position.getByRole("button", { name: `Art von «${name}» ändern` });
  await button.click();
  await position.getByRole("combobox", { name: "Art" }).selectOption(chosen);
  await position.getByRole("button", { name: "Speichern" }).click();
  await expect(position.getByRole("status")).toHaveText(`Gespeichert. Gilt überall, wo «${name}» vorkommt.`);
  await expect(button).toHaveText(chosen);
  await page.goto("/assets");
  const spread = page.locator("section").filter({ has: page.getByRole("heading", { name: "Guthaben nach Anlage" }) });
  await expect(spread.getByRole("listitem").filter({ hasText: chosen })).toContainText(part);
});

// Other tests change what the accounts are called.
test("a transfer leads to its other side and back", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 4321/ }).click();
  await page.getByRole("link", { name: /1\.–30\. September 2026/ }).click();
  const received = page.getByRole("listitem").filter({ hasText: "Zahlung erhalten, danke" });
  await expect(received).toContainText(/Übertrag von .+ ·· 1234/);
  await received.getByRole("link").click();
  const paid = page.getByRole("listitem").filter({ hasText: "Kartenabrechnung 4321" });
  await expect(paid).toContainText(/Übertrag auf .+ ·· 4321/);
  await expect(page.getByRole("listitem").filter({ hasText: "Übertrag auf" })).toHaveCount(1);
});

test("a category is corrected for a payee, and counts on its other statements too", async ({ page }, { project }) => {
  const [text, payee, category, isElsewhere] =
    project.name === "desktop"
      ? ["Nebenkosten Musterstrasse", "Musterstrasse", "Unterhalt einer Immobilie", true]
      : ["Laden an der Ecke", "Laden an der Ecke", "Lebensmittel", false];
  const payment = page.getByRole("listitem").filter({ hasText: text });
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await page.getByRole("link", { name: /1\.–30\. November 2026/ }).click();
  const button = payment.getByRole("button", { name: `Kategorie von «${text}» ändern` });
  await button.click();
  await payment.getByRole("combobox", { name: "Kategorie" }).selectOption(category);
  await expect(payment.getByRole("checkbox", { name: /^Für alle/ })).toBeChecked();
  await payment.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(payment.getByRole("status").first()).toHaveText(`Gespeichert. Gilt für alle Zahlungen mit «${payee}».`);
  await expect(button).toHaveText(category);
  if (isElsewhere) {
    await page.getByRole("link", { name: "Zurück zum Konto" }).click();
    await page.getByRole("link", { name: /1\.–30\. September 2026/ }).click();
    await expect(button).toHaveText(category);
  }
});

test("a question is answered with one click", async ({ page }, { project }) => {
  await page.goto("/check");
  const [about, answer, saved] =
    project.name === "desktop"
      ? [/Dieses Konto ist neu/, "Anna (empfohlen)", "Ändern kannst du es unter «Konten»"]
      : [/eine Kontonummer, die Pica nicht kennt/, "Ja, dasselbe Konto (empfohlen)", "Pica kennt jetzt beide Nummern"];
  const question = page.getByRole("listitem").filter({ hasText: about });
  if (project.name !== "desktop") {
    await expect(question).toContainText("Neue Kontonummer: ·· 9753");
  }
  await question.getByRole("button", { name: answer }).click();
  await expect(page.getByRole("status").filter({ hasText: saved })).toBeInViewport();
  await expect(question).toHaveCount(0);
});

test("a balance after a gap is confirmed, or its import taken back", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would answer the same question");
  await page.goto("/check");
  const question = page.getByRole("listitem").filter({ hasText: "fehlt ein anderer" });
  await expect(question).toContainText("Kontostand am 30. November 2026: CHF");
  await expect(question.getByRole("button", { name: "Nein, das stimmt nicht" })).toBeVisible();
  await question.getByRole("link", { name: "Zum Auszug" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("November 2026");
  await page.goBack();
  await question.getByRole("button", { name: "Ja, das stimmt" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Gespeichert." })).toBeInViewport();
  await expect(question).toHaveCount(0);
});

test("an answer is noted where somebody is, without moving the page", async ({ page }) => {
  // With a low window, the end of the list is far away. Nothing is stored, as other tests answer the same questions.
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 400, height: 420 });
  await page.route("**/api/flags/*", (route) => route.fulfill({ json: {} }));
  await page.goto("/check");
  const answer = page.getByRole("button", { name: "Ja, das stimmt" }).first();
  await answer.scrollIntoViewIfNeeded();
  const place = await page.evaluate(() => window.scrollY);
  await answer.click();
  await expect(page.getByRole("status").filter({ hasText: "Gespeichert." })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(place);
});

test("a payment that stands out says why, and leaves the list", async ({ page }, { project }) => {
  const [name, why] =
    project.name === "desktop"
      ? ["Velowerkstatt Muster", "Dieselbe Zahlung gab es schon am 10. November 2026"]
      : ["Nebenkosten Musterstrasse", "An Musterstrasse ging vorher noch nie Geld"];
  await page.goto("/check");
  const payment = page.getByRole("listitem").filter({ hasText: name });
  await expect(payment).toContainText(why);
  await payment.getByRole("button", { name: "In Ordnung" }).click();
  await expect(page.getByRole("status").filter({ hasText: "weist nicht mehr auf diese Zahlung hin" })).toBeInViewport();
  await expect(payment).toHaveCount(0);
});

test("the limits for payments that stand out can be changed, and set back", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would change the same limit");
  await page.goto("/check");
  await page.getByRole("link", { name: "Regeln" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Regeln für Hinweise");
  // No made-up payment stands out by this one, as other tests look at those at the same time.
  const limit = page.getByLabel("Mindestens um diesen Betrag höher");
  const reset = page.getByRole("button", { name: "Vorgaben wiederherstellen" });
  await expect(limit).toHaveValue("100");
  await expect(reset).toHaveCount(0);
  await limit.fill("250");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("status").filter({ hasText: "gelten jetzt diese Grenzen" })).toBeInViewport();
  await page.reload();
  await expect(limit).toHaveValue("250");
  await reset.click();
  await expect(page.getByRole("status").filter({ hasText: "gelten wieder die Vorgaben" })).toBeInViewport();
  await expect(limit).toHaveValue("100");
  await page.reload();
  await expect(limit).toHaveValue("100");
  await page.getByRole("main").getByRole("link", { name: "Prüfen", exact: true }).click();
  await expect(page).toHaveURL("/check");
});

test("an account is pointed out below an amount somebody sets, until they say it is in order", async ({ page }, {
  project,
}) => {
  const [digits, other] = project.name === "desktop" ? ["2211", "50"] : ["8642", "99'999.50"];
  await page.goto("/check/rules");
  await page.getByRole("button", { name: "Hinweis hinzufügen" }).click();
  const account = page.getByRole("combobox", { name: "Konto", exact: true });
  await account.selectOption((await account.getByRole("option", { name: digits }).textContent()) ?? "");
  const amount = page.getByLabel(/^Betrag in /);
  await amount.fill("viel");
  await page.locator("form").getByRole("button", { name: "Speichern" }).last().click();
  await expect(page.getByRole("alert").filter({ hasText: "nur mit Ziffern" })).toBeVisible();
  await amount.fill(other);
  await page.locator("form").getByRole("button", { name: "Speichern" }).last().click();
  await expect(page.getByRole("status").filter({ hasText: "steht es unter «Prüfen»" })).toBeInViewport();

  await page.goto("/check");
  const reached = page.getByRole("listitem").filter({ hasText: digits }).filter({ hasText: "Weniger als" });
  await expect(reached).toContainText("30. November 2026");
  await reached.getByRole("button", { name: "In Ordnung" }).click();
  await expect(page.getByRole("status").filter({ hasText: "mit dem nächsten Auszug" })).toBeInViewport();
  await expect(reached).toHaveCount(0);

  await page.goto("/check/rules");
  const remove = page.getByRole("button", { name: new RegExp(`${digits}, Weniger als .*: Hinweis entfernen`) });
  await remove.click();
  await expect(remove).toHaveCount(0);
});

test("a file that waits says what to do, and leaves the list", async ({ page }, { project }) => {
  const [name, what] =
    project.name === "desktop" ? ["scan0001.pdf", "Die Datei ist ein Bild"] : ["Foto.jpg", "Das ist kein PDF"];
  await page.goto("/check");
  const file = page.getByRole("listitem").filter({ hasText: name });
  await expect(page.getByRole("group", { name: what }).getByRole("listitem").filter({ hasText: name })).toBeVisible();
  await file.getByRole("button", { name: "Erledigt" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: `«${name}» steht nicht mehr auf der Liste` }),
  ).toBeInViewport();
  await expect(file).toHaveCount(0);
});

test("a statement that doesn't exist isn't missed anymore, until the note is removed", async ({ page }, {
  project,
}) => {
  const month = project.name === "desktop" ? "1.–31. August 2026" : "1.–31. Oktober 2026";
  await page.goto("/check");
  const old = page.getByRole("button", { name: "Ältere anzeigen" });
  if (await old.isVisible()) {
    await old.click();
  }
  await page.locator("summary").filter({ hasText: "·· 4321" }).click();
  const answers = page.getByRole("group", { name: month });
  await answers.getByRole("button", { name: "Gibt es nicht" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pica sucht diesen Auszug nicht mehr" })).toBeInViewport();
  await expect(answers).toHaveCount(0);

  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 4321/ }).click();
  await page.getByRole("button", { name: `«${month}: Auszug gibt es nicht» entfernen` }).click();
  await expect(page.getByText(`${month} fehlt`)).toBeVisible();
});

test("missing statements can be filtered by person", async ({ page }) => {
  await page.goto("/check");
  const missing = page.locator("details");
  await expect(missing.filter({ hasText: "·· 1234" })).toHaveCount(1);
  await page.getByRole("group", { name: "Person" }).getByText("Beat", { exact: true }).click();
  await expect(missing.filter({ hasText: "·· 1357" })).toHaveCount(1);
  await expect(missing.filter({ hasText: "·· 1234" })).toHaveCount(0);
});

test("an import is undone only after asking, and the document says what to do next", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would undo the same one");
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 2468/ }).click();
  await page.getByRole("link", { name: /1\.–31\. Oktober 2026/ }).click();
  const undo = page.getByRole("button", { name: "Import rückgängig machen" });
  const dialog = page.getByRole("dialog");
  await undo.click();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(undo).toBeEnabled();
  await undo.click();
  await dialog.getByRole("button", { name: "Rückgängig machen" }).click();
  await expect(page).toHaveURL(/\/documents\//);
  await expect(page.getByText("lege sie in die Inbox")).toBeVisible();
  await expect(page.getByText("Import rückgängig gemacht")).toBeVisible();
  await expect(undo).toHaveCount(0);
});

test("the documents are listed by kind, each with its history and a link to the original", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Dokumente");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dokumente");
  const files = page.getByRole("main").getByRole("listitem");
  await expect(files.filter({ hasText: "Account statement" }).first()).toBeVisible();
  await page.getByLabel("Art", { exact: true }).selectOption("Bedingungen");
  await expect(files).toHaveCount(1);
  await files.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2026-03-01 Musterbank AGB.pdf");
  await expect(page.getByText("Banks/Musterbank/Documents/2026")).toBeVisible();
  await expect(page.getByText("In Pica aufgenommen")).toBeVisible();
  const link = page.getByRole("link", { name: /^In OneDrive öffnen/ });
  await expect(link).toHaveAttribute("href", /^https:\/\/onedrive\.live\.com\/\?id=0123456789ABCDEF%21s/);
});

test("a new number that somebody took for this account's can still be another's", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1357/ }).click();
  await page.getByRole("link", { name: /1\.–31\. Oktober 2026/ }).click();
  await page.getByRole("button", { name: "Gehört zu einem anderen Konto" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1.–31. Oktober 2026");
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1.–31. Oktober 2026");
});

test("an unknown document is not found", async ({ page }) => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect((await page.goto(`/documents/${id}`))?.status()).toBe(404);
  }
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

  test("sees and answers the same, and can't take an import back", async ({ page, request }) => {
    await page.goto("/check");
    await expect(page.getByText("Auszug Dezember.pdf")).toBeVisible();
    await page.locator("summary").filter({ hasText: "·· 1357" }).click();
    await expect(page.getByRole("button", { name: "Gibt es nicht" }).first()).toBeVisible();
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 1357/ }).click();
    await page.getByRole("link", { name: /1\.–31\. Oktober 2026/ }).click();
    await expect(page.getByRole("heading", { name: "Zahlungen" })).toBeVisible();
    await expect(page.getByRole("button", { name: /rückgängig|anderen Konto/ })).toHaveCount(0);
    const answer = await request.patch(`/api/documents/${crypto.randomUUID()}`, {
      headers: { origin: FAMILY_URL },
      data: { status: "undone" },
    });
    expect(answer.status()).toBe(403);
  });

  test("answers what Claude couldn't decide", async ({ page }, { project }) => {
    test.skip(project.name !== "desktop", "Both would answer the same");
    await page.goto("/check");
    const file = page.getByRole("listitem").filter({ hasText: "Kontoauszug alt.pdf" });
    await file.getByRole("button", { name: "Erledigt" }).click();
    await expect(page.getByRole("status").filter({ hasText: "steht nicht mehr auf der Liste" })).toBeInViewport();
    await expect(file).toHaveCount(0);
  });
});
