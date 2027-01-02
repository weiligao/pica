import { expect, test } from "./fixtures";
import { ANNA, FAMILY_URL, openFromMenu } from "./people";

// The made-up properties are in scripts/sample-figures.ts.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview leads to the properties, and one shows each person's part", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Properties");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Properties");
  await expect(page.getByRole("link", { name: /Wohnung in den Bergen/ })).toContainText("No value yet");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wohnung am See");
  await expect(page.getByText("Musterweg 1, 8000 Musterstadt")).toBeVisible();
  const item = (text: string) => page.getByRole("listitem").filter({ hasText: text });
  await expect(page.getByRole("definition").filter({ hasText: "CHF 450'000.00" })).toBeVisible();
  await expect(page.getByRole("link", { name: /·· 8888/ })).toContainText("For this property: CHF -450'000.00");
  await expect(item("Anna").first()).toContainText(/50%.*CHF 225'000\.00/);
  await expect(item("15 October 2025")).toContainText(/Bank's estimate.*CHF 900'000\.00/);
});

test("a property is added, gets a value and is deleted", async ({ page }, { project }) => {
  const name = `Parkplatz ${project.name}`;
  await page.goto("/properties");
  await page.getByText("Add property").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("combobox", { name: "Type" }).selectOption("Garage space");
  await page.getByLabel("Address (optional)").fill("Musterweg 2");
  await page.getByLabel("Owned since").fill("2020-03-01");
  // All of it somebody else's, so that the family's totals in other tests stay the same.
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person outside the family");
  await page.getByRole("textbox", { name: "Name of the person" }).fill(`Frieda ${project.name}`);
  const share = page.getByRole("textbox", { name: "Share" });
  await share.fill("50%");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("All shares together have to be 100%.")).toBeVisible();
  await share.fill("1/1");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByText("Garage space · Switzerland")).toContainText("Musterweg 2");
  await expect(page.getByText("Enter a value.", { exact: false })).toBeVisible();
  await page.getByLabel("Value in CHF").fill("650'000");
  const valueForm = page.locator("form").filter({ has: page.getByLabel("Value in CHF") });
  await valueForm.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("definition")).toHaveText("CHF 650'000.00");
  await expect(page.getByRole("listitem").filter({ hasText: "Frieda" })).toContainText("Not in the family");

  await page.getByRole("button", { name: "Delete property" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Properties");
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});

test("a property shows what is left of its rent, and what is missing", async ({ page }) => {
  await page.goto("/properties");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  const row = (term: string) => page.locator("dl > div").filter({ has: page.getByText(term, { exact: true }) });
  await expect(row("Rent")).toContainText("CHF 9'000.00");
  await expect(row("Costs")).toContainText("CHF -1'100.00");
  // Two of the three months of the notice, and nine tenths of them, by the value of the flat and its space.
  await expect(row("Mortgage interest")).toContainText("CHF -932.40");
  await expect(row("What is left")).toContainText("CHF 6'967.60");
  await expect(page.getByText(/no statement of .* for: 1–30 September 2026/)).toBeVisible();
  await expect(page.getByText(/noted that there is no statement of .* for: 1 January – 31 July 2026/)).toBeVisible();
  await expect(page.getByText(/no notice of .* for: 1 December 2025/)).toBeVisible();
  await page.getByText("Assigned payments (6)").click();
  await page
    .getByRole("link", { name: /Petra Beispiel/ })
    .first()
    .click();
  // One rent for both. It can't be for work, so nothing offers that.
  const payment = page.getByRole("listitem").filter({ hasText: "Petra Beispiel" });
  await expect(payment.getByRole("link", { name: "Wohnung am See" })).toBeVisible();
  await expect(payment.getByRole("link", { name: "Parkplatz am See" })).toBeVisible();
  await payment.getByRole("button", { name: /Change the category/ }).click();
  await expect(payment.getByRole("combobox", { name: "Property" })).toHaveValue("several");
  await expect(payment.getByLabel("Part for “Parkplatz am See”")).toHaveValue("150.00");
  await expect(payment.getByRole("button", { name: /work expense/ })).toHaveCount(0);
});

test("a payment is assigned to a property and taken off it, and a year is added", async ({ page }, { project }) => {
  const name = `Miethaus ${project.name}`;
  // One for each, as both run at the same time.
  const payee = project.name === "desktop" ? "Sanitär Beispiel" : "Maler Beispiel";
  await page.goto("/properties");
  await page.getByText("Add property").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByLabel("Owned since").fill("2020-03-01");
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person outside the family");
  await page.getByRole("textbox", { name: "Name of the person" }).fill(`Gerda ${project.name}`);
  await page.getByRole("textbox", { name: "Share" }).fill("1/1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  await page.getByText("Enter year").click();
  const years = page.locator("section").filter({ has: page.getByRole("heading", { name: "Figures per year" }) });
  await years.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter at least one amount.")).toBeVisible();
  await years.getByLabel("Year", { exact: true }).fill("2025");
  await years.getByLabel("Additional costs, in CHF").fill("3'200.50");
  await years.getByRole("button", { name: "Save" }).click();
  await expect(years.getByRole("definition")).toHaveText("CHF 3'200.50");
  // One more figure for the same year keeps the first.
  await years.getByLabel("Year", { exact: true }).fill("2024");
  await years.getByLabel("Year", { exact: true }).fill("2025");
  await years.getByLabel("Eigenmietwert, in CHF").fill("18600");
  await years.getByRole("button", { name: "Save" }).click();
  await expect(years.getByRole("definition")).toHaveText(["CHF 3'200.50", "CHF 18'600.00"]);

  await page.getByRole("button", { name: `Assign: “${payee}”` }).click();
  await expect(page.getByText(`Applies to all payments with “${payee}”.`, { exact: false })).toBeVisible();
  await page.getByText("Assigned payments (1)").click();
  await page.getByRole("link", { name: payee }).click();
  const payment = page.getByRole("listitem").filter({ hasText: payee });
  await expect(payment.getByRole("link", { name })).toBeVisible();
  await payment.getByRole("button", { name: /Change the category/ }).click();
  await payment.getByRole("combobox", { name: "Property" }).selectOption("None");
  await payment.getByRole("button", { name: /^Save property/ }).click();
  await expect(payment.getByRole("link", { name })).toHaveCount(0);

  await payment.getByRole("combobox", { name: "Property" }).selectOption("Several");
  await payment.getByLabel(`Part for “${name}”`).fill("100");
  await payment.getByRole("button", { name: /^Save property/ }).click();
  await expect(payment.getByText("Enter an amount for at least two properties", { exact: false })).toBeVisible();

  // Deleting the property would do, but "none" stays and would hide the payment from the next run.
  await payment.getByRole("combobox", { name: "Property" }).selectOption(name);
  await payment.getByRole("button", { name: /^Save property/ }).click();
  await payment.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Delete property" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Properties");
});

test("a property shows who rents it, and earlier tenants on request", async ({ page }) => {
  await page.goto("/properties");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  const tenancy = page.getByRole("article").filter({ hasText: "Petra Beispiel" });
  await expect(tenancy).toContainText("Since 1 April 2022");
  await expect(tenancy.getByText("Total per month").locator("..")).toContainText("CHF 2'400.00");
  await expect(tenancy.getByText("Agreed", { exact: true }).locator("..")).toContainText("CHF 6'000.00");
  // 2'050.00 by an index that rose from 107.0 to 109.5.
  await expect(tenancy.getByText("Net rent by index", { exact: false }).locator("..")).toContainText("2'097.89");
  await expect(tenancy.getByText("More than today").locator("..")).toContainText("47.89");
  const earlier = page.getByRole("heading", { name: "Fritz Muster" });
  await expect(earlier).toBeHidden();
  await page.getByText("Show earlier tenancies (1)").click();
  await expect(earlier).toBeVisible();
});

test("a tenancy is added, gets a new rent, and ends", async ({ page }, { project }) => {
  const name = `Mietwohnung ${project.name}`;
  const tenant = `Gustav ${project.name}`;
  await page.goto("/properties");
  await page.getByText("Add property").click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByLabel("Owned since").fill("2020-03-01");
  await page.getByRole("combobox", { name: "Person" }).selectOption("Person outside the family");
  await page.getByRole("textbox", { name: "Name of the person" }).fill(`Hanna ${project.name}`);
  await page.getByRole("textbox", { name: "Share" }).fill("1/1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  await page.getByText("Enter tenancy").click();
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tenancies" }) });
  await section.getByLabel("Tenant").fill(tenant);
  await section.getByLabel("E-mail (optional)").fill("gustav@example.com");
  await section.getByLabel("Start").fill("2024-05-01");
  await section.getByLabel("Net rent per month, in CHF").fill("viel");
  await section.getByRole("button", { name: "Save" }).click();
  await expect(section.getByText("Enter each rent as a number", { exact: false })).toBeVisible();
  await section.getByLabel("Net rent per month, in CHF").fill("1'500");
  await section.getByRole("button", { name: "Save" }).click();
  const tenancy = page.getByRole("article").filter({ has: page.getByRole("heading", { name: tenant }) });
  await expect(tenancy).toContainText("Since 1 May 2024");

  await tenancy.getByText(`Rents of “${tenant}”`).click();
  await tenancy.getByLabel("Applies from").fill("2025-05-01");
  await tenancy.getByLabel("Net rent per month, in CHF").fill("1'560");
  await tenancy.getByLabel("The net rent is an index-linked rent").check();
  await tenancy.getByLabel("Month of the index", { exact: false }).fill("8.2024");
  await tenancy.getByRole("button", { name: "Save rent" }).click();
  await expect(tenancy.getByText("More than today").locator("..")).toContainText("36.44");
  await expect(tenancy.getByText("Total per month").locator("..")).toContainText("CHF 1'560.00");
  await tenancy.getByText(`Deposit account of “${tenant}”`).click();
  await tenancy.getByLabel("Agreed deposit, in CHF").fill("4'500");
  await tenancy.getByRole("button", { name: "Save deposit" }).click();
  await expect(tenancy.getByText("The deposit isn't paid yet.")).toBeVisible();

  await tenancy.getByText(`Change the details of “${tenant}”`).click();
  await tenancy.getByLabel("End (empty while open)").fill("2025-12-31");
  await tenancy.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Show earlier tenancies (1)")).toBeVisible();

  // "To check" asks whether the contact can be deleted.
  const question = page.getByRole("listitem").filter({ hasText: `The tenancy with ${tenant}` });
  await page.goto("/check");
  await question.getByRole("button", { name: "Yes, delete phone and e-mail" }).click();
  await expect(page.getByText("Phone and e-mail are deleted.")).toBeVisible();
  await expect(question).toHaveCount(0);

  await page.goto("/properties");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.getByRole("button", { name: "Delete property" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Properties");
});

test("a property has contacts and documents", async ({ page }, { project }) => {
  await page.goto("/properties");
  await page.getByRole("link", { name: /Wohnung am See/ }).click();
  await expect(page.getByRole("link", { name: "verwaltung@example.com" })).toBeVisible();
  const papers = page.locator("section").filter({ has: page.getByRole("heading", { name: "Documents" }) });
  await expect(papers.getByRole("link", { name: /Mietvertrag/ })).toBeVisible();
  const invoice = "2026-10-12 Beispiel AG Rechnung.pdf";
  // Desktop and phone share the family's data.
  if (project.name === "desktop") {
    await papers.getByLabel("Assign document").selectOption(invoice);
    await papers.getByRole("button", { name: "Save" }).click();
    await expect(papers.getByRole("link", { name: invoice })).toBeVisible();
    await papers.getByRole("button", { name: `Stop assigning “${invoice}”` }).click();
    await expect(papers.getByText("The document stays in OneDrive.", { exact: false })).toBeVisible();
  }

  const name = `Makler ${project.name}`;
  await page.getByText("Add contact").click();
  const contacts = page.locator("section").filter({ has: page.getByRole("heading", { name: "Contacts" }) });
  const form = contacts.locator("form").last();
  await form.getByLabel("Role").selectOption("Finds tenants");
  await form.getByLabel("Name of the person or company").fill(name);
  await form.getByRole("button", { name: "Save" }).click();
  const contact = page.getByRole("article").filter({ has: page.getByRole("heading", { name }) });
  await expect(contact).toContainText("Finds tenants");
  await contact.getByText(`Change the contact “${name}”`).click();
  await contact.getByRole("button", { name: "Delete contact" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(contact).toBeHidden();
});
