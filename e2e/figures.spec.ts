import { expect, test } from "./fixtures";
import { ANNA, BEAT, FAMILY_URL, openFromMenu } from "./people";

// The made-up figures are in scripts/sample-figures.ts. Desktop and phone share them, so each changes something else.
test.use({ baseURL: FAMILY_URL, storageState: ANNA });

test("the overview adds up all accounts and leads to what needs a look", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Total" })).toBeVisible();
  await expect(main.getByText(/^CHF .*\d\.\d{2}$/).first()).toBeVisible();
  await expect(main.getByText(/^Last import: /)).toBeVisible();
  await page.getByRole("link", { name: /items to check/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("To check");

  // Why the total may still change is one note below it.
  await page.goto("/");
  await page.getByRole("link", { name: /^Not certain yet .*confirmed.* CHF\s\d/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("To check");
});

test("an account leads to its statements and their payments", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await expect(page.getByText("Balance on 30 November 2026")).toBeVisible();
  await page.getByRole("link", { name: /1–30 November 2026/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Laden an der Ecke" })).toContainText("-45.60");
  await page.getByRole("link", { name: "Back to the account" }).click();
  await expect(page.getByRole("heading", { name: "Statements" })).toBeVisible();
});

test("a depot shows what it earned and cost, and what was bought and sold", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 9753/ }).click();
  const returns = page.locator("section").filter({ has: page.getByRole("heading", { name: "Return and costs" }) });
  await expect(returns.getByText("31 December 2024 – 30 November 2026")).toBeVisible();
  await expect(returns.getByText(/% per year$/).first()).toBeVisible();
  await returns.getByLabel("Period").selectOption("2026");
  await expect(returns.getByText("31 December 2025 – 30 November 2026")).toBeVisible();
  await expect(returns.getByText("Costs CHF 111.25")).toBeVisible();
  await expect(returns.getByText("Gain per investment")).toBeHidden();
  await returns.locator("summary").first().click();
  await expect(returns.getByText("Gain per investment")).toBeVisible();
  await returns.getByText("Purchases, sales and dividends").click();
  const sale = returns.getByRole("listitem").filter({ hasText: "Sale, 21 September 2026" });
  await expect(sale).toContainText("30 units at CHF 116.00");
  await sale.getByRole("link", { name: /To the document/ }).click();
  await page.getByRole("link", { name: "View the securities account" }).click();
  await expect(page.getByRole("heading", { name: "Return and costs" })).toBeVisible();
});

test("a depot and a Säule 3a in funds show what they hold", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 9753/ }).click();
  await expect(page.getByText("Value on 30 November 2026").first()).toBeVisible();
  const worth = page.getByRole("region", { name: "Value over time" });
  await expect(worth.getByRole("radio")).toHaveCount(5);
  await worth.getByRole("radio", { name: /^31 August 2026/ }).focus();
  await page.keyboard.press("Space");
  await expect(worth.getByRole("paragraph")).toHaveText("31 August 2026: CHF 17'250.00");
  await expect(worth.getByText(/line is broken/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Payments of this account" })).toHaveCount(0);
  const positions = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Investments" }) })
    .getByRole("listitem");
  await expect(positions.first()).toContainText("120 units at CHF 101.20");
  await expect(positions.filter({ hasText: "Musterstadt" })).toContainText("CHF 5'000 at 98.5%");
  await expect(positions.filter({ hasText: "Not counted" })).toContainText("·· 1234");
  await expect(page.getByRole("link", { name: /Description on justetf\.com/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /justetf\.com ?: Sample ETF North America/ })).toHaveAttribute(
    "href",
    "https://www.justetf.com/de/etf-profile.html?isin=IE00SAMPLE04",
  );
  await page.getByRole("link", { name: /30 November 2026/ }).click();
  await expect(page.getByText("Total value")).toBeVisible();
  await expect(page.getByText("CHF 18'500.00")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payments" })).toHaveCount(0);

  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 7531/ }).click();
  await expect(positions.first()).toContainText("45.123 units at CHF 200.50");
});

test("a pension fund shows what it is worth and the pension it expects, and asks to compare it", async ({ page }) => {
  await page.goto("/check");
  const question = page.getByRole("listitem").filter({ hasText: "·· 4711" });
  await expect(question).toContainText("Is this value right?");
  await question.getByRole("button", { name: "Is this value right?" }).click();
  await expect(question.getByRole("dialog")).toContainText("doesn't show how the value is made up");
  await expect(question).toContainText("CHF 85'000.00");
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 4711/ }).click();
  await page.getByRole("button", { name: "Value on 30 November 2026" }).click();
  await expect(page.getByText(/This is the vested benefit/)).toBeVisible();
  const chart = page.getByRole("region", { name: /^Pension per month/ });
  await expect(chart.getByText("* Regular retirement age according to the document")).toBeVisible();
  await expect(chart.getByRole("radio", { name: /^At 65\*: CHF 2'100\.00/ })).toBeChecked();
  // The chart scrolls to where the mouse rests, and pointing at an age shows it instead of the chosen one.
  await page.mouse.move(0, 0);
  await chart.getByRole("radio", { name: /^At 62/ }).press("Space");
  await expect(chart.getByText("CHF 300.00 less than at the regular retirement age")).toBeVisible();
  await expect(chart.getByText("Or CHF 412'000.00 once instead of the pension")).toBeVisible();
  const expected = page.getByRole("listitem").filter({ hasText: "At 65" });
  await page.getByText("All details as a list").click();
  await expect(expected).toContainText("CHF 2'100.00 per month");
  await expect(expected).toContainText("Lump sum: CHF 465'000.00");
  await expect(page.getByRole("heading", { name: "Value over time" })).toBeVisible();
  await page.getByRole("link", { name: /30 November 2026/ }).click();
  await expect(page.getByRole("link", { name: "Back to the account" })).toBeVisible();
  await expect(page.getByText("Paid in")).toBeVisible();
  await expect(chart).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payments" })).toHaveCount(0);
});

test("a life insurance shows each of its insurer's forecasts, the most cautious first", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8080/ }).click();
  await expect(page.locator("section").filter({ hasText: "What the value is made of" })).toContainText(
    /Surrender value.*12'300\.00.*Surplus.*200\.00/,
  );
  await expect(page.getByRole("listitem").filter({ hasText: "At 65" })).toHaveText([
    /Guaranteed.*0\.5%.*38'500\.00/,
    /Cautious estimate.*1%.*41'000\.00/,
    /Medium estimate.*2%.*46'500\.00/,
    /Optimistic estimate.*3\.5%.*56'000\.00/,
  ]);
});

test("a mortgage shows the debt, its interest and who owes it, and counts only with its property", async ({ page }) => {
  await page.goto("/check");
  await expect(page.getByRole("listitem").filter({ hasText: "·· 8888" })).toContainText("CHF -500'000.00");
  // The notice has another mortgage too, so that both are one question.
  await expect(page.getByRole("listitem").filter({ hasText: "·· 8888" })).toContainText("CHF -300'000.00");
  await page.goto("/");
  await expect(page.getByRole("definition").filter({ hasText: "CHF -300'000.00" })).toBeVisible();
  await expect(page.getByText("CHF 678'251.30")).toBeVisible();
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8899/ }).click();
  await page.getByRole("button", { name: "Open debt on 30 November 2026" }).click();
  await expect(page.getByText(/A mortgage only counts in the totals/)).toBeVisible();
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8888/ }).click();
  await expect(page.getByRole("link", { name: /Wohnung am See/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Parkplatz am See/ })).toBeVisible();
  await expect(page.getByText("1.25% per year")).toBeVisible();
  await expect(page.getByText("31 March 2030")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Beat Muster" })).toContainText("50% CHF 250'000.00");
  await page.getByRole("link", { name: /30 November 2026/ }).click();
  await expect(page.getByText("CHF 4'062.50")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payments" })).toHaveCount(0);
});

test("a mortgage shows what was paid back and what its plan leads to, and a plan can be added", async ({ page }, {
  project,
}) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8888/ }).click();
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Repayment plan" }) });
  await expect(section.getByText("Repaid so far")).toBeVisible();
  await expect(section.getByRole("definition").first()).toHaveText("CHF 2'500.00");
  // Planned for a day that has passed, and no document shows it yet.
  await expect(section.locator("dl > div").filter({ hasText: "Planned since the latest document" })).toContainText(
    "31 December 2026",
  );
  await expect(section.locator("dl > div").filter({ hasText: "Next planned repayment" })).not.toContainText("2026");
  await section.getByText("All repayments").click();
  await expect(section.getByText("Between 31 August 2026 and 30 November 2026")).toBeVisible();
  const chart = page.getByRole("region", { name: "Open debt over time" });
  await chart
    .locator("label")
    .filter({ hasText: /31 December 2027/ })
    .click();
  await expect(chart).toContainText("31 December 2027: CHF -487'500.00Expected by plan");

  // Each its own, as both use the same data.
  const year = project.name === "desktop" ? "2035" : "2036";
  await section.getByRole("button", { name: "Plan repayment" }).click();
  await section.getByLabel("How do you repay?").selectOption("payment");
  await expect(section.getByLabel("Interest rate per year in %")).toHaveValue("1.25");
  await expect(section.getByLabel("End of the fixed interest rate")).toHaveValue("2030-03-31");
  await section.getByLabel("Interest and repayment together in CHF").fill("viel");
  await section.getByLabel("First payment").fill(`${year}-01-31`);
  await section.getByLabel("End of the fixed interest rate").fill(`${year}-12-31`);
  await section.getByRole("button", { name: "Save" }).click();
  await expect(section.getByText("with digits only")).toBeVisible();
  await section.getByLabel("Interest and repayment together in CHF").fill("1'500");
  await section.getByRole("button", { name: "Save" }).click();
  await expect(section.getByText("Saved.")).toBeVisible();
  const added = section.getByRole("listitem").filter({ hasText: `31 January ${year}` });
  await expect(added).toContainText("CHF 1'500.00 per month, with 1.25% interest");
  await added.getByRole("button").click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(added).toHaveCount(0);
});

test("a SARON mortgage shows the bank's margin, and a single repayment can be planned", async ({ page }, {
  project,
}) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 8899/ }).click();
  const row = (term: string) => page.locator("dl > div").filter({ hasText: term });
  await expect(row("Type of interest rate").getByRole("definition")).toHaveText("SARON");
  await expect(row("Of this, the bank's margin").getByRole("definition")).toHaveText("0.85% per year");

  // Each its own, as both use the same data.
  const year = project.name === "desktop" ? "2028" : "2029";
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Repayment plan" }) });
  await expect(section.getByText("CHF 20'000.00 once")).toBeVisible();
  await section.getByRole("button", { name: "Plan repayment" }).click();
  await section.getByLabel("How do you repay?").selectOption("once");
  await expect(section.getByLabel("How often?")).toHaveCount(0);
  await section.getByLabel("Repayment in CHF").fill("15'000");
  await section.getByLabel("Day of the repayment").fill(`${year}-05-31`);
  await section.getByRole("button", { name: "Save" }).click();
  const added = section.getByRole("listitem").filter({ hasText: `31 May ${year}` });
  await expect(added).toContainText("CHF 15'000.00 once");
  await added.getByRole("button").click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(added).toHaveCount(0);
});

test("documents are found by name, and listed by year", async ({ page }) => {
  await page.goto("/documents");
  const sections = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(sections.first()).toHaveText("Waiting for you to check");
  await expect(page.getByRole("heading", { name: "2026", exact: true })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search by name" });
  await search.fill("8888 others");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(sections).toHaveText(["2026"]);
  await search.fill("gibt es nicht");
  await expect(page.getByText("No document found.")).toBeVisible();
});

test("one document with two mortgages leads to both, and its undo says so", async ({ page }) => {
  await page.goto("/documents");
  await page.getByRole("link", { name: /Mortgage 8888 CHF and others/ }).click();
  await expect(page.getByRole("link", { name: /^View .*·· 88\d\d/ })).toHaveCount(2);
  await page.getByRole("link", { name: /^View .*·· 8899/ }).click();
  await page.getByRole("button", { name: "Undo import" }).click();
  await expect(page.getByRole("dialog")).toContainText("The figures of all of them disappear");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
});

test("the class of an investment is corrected, and counts in the spread", async ({ page }, { project }) => {
  // Each its own, as both use the same data.
  const [name, chosen, part] =
    project.name === "desktop"
      ? ["Sample ETF North America", "Commodities, such as gold", "CHF 942.40"]
      : ["1.5% Musterstadt 2031", "Other investment", "CHF 4'937.50"];
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 9753/ }).click();
  const position = page.getByRole("listitem").filter({ hasText: name });
  const button = position.getByRole("button", { name: `Change the type of “${name}”` });
  await button.click();
  await position.getByRole("combobox", { name: "Type" }).selectOption(chosen);
  await position.getByRole("button", { name: "Save" }).click();
  await expect(position.getByRole("status")).toHaveText(`Saved. Applies wherever “${name}” appears.`);
  await expect(button).toHaveText(chosen);
  await page.goto("/assets");
  const spread = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Assets by type of investment" }) });
  await expect(spread.getByRole("listitem").filter({ hasText: chosen })).toContainText(part);
});

// Other tests change what the accounts are called.
test("a transfer leads to its other side and back", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 4321/ }).click();
  await page.getByRole("link", { name: /1–30 September 2026/ }).click();
  const received = page.getByRole("listitem").filter({ hasText: "Zahlung erhalten, danke" });
  await expect(received).toContainText(/Transfer from .+ ·· 1234/);
  await received.getByRole("link").click();
  const paid = page.getByRole("listitem").filter({ hasText: "Kartenabrechnung 4321" });
  await expect(paid).toContainText(/Transfer to .+ ·· 4321/);
  await expect(page.getByRole("listitem").filter({ hasText: "Transfer to" })).toHaveCount(1);
});

test("a category is corrected for a payee, and counts on its other statements too", async ({ page }, { project }) => {
  const [text, payee, category, isElsewhere] =
    project.name === "desktop"
      ? ["Nebenkosten Musterstrasse", "Musterstrasse", "Property upkeep", true]
      : ["Laden an der Ecke", "Laden an der Ecke", "Groceries", false];
  const payment = page.getByRole("listitem").filter({ hasText: text });
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await page.getByRole("link", { name: /1–30 November 2026/ }).click();
  const button = payment.getByRole("button", { name: `Change the category of “${text}”` });
  await button.click();
  await payment.getByRole("combobox", { name: "Category" }).selectOption(category);
  await expect(payment.getByRole("checkbox", { name: /^For all/ })).toBeChecked();
  await payment.getByRole("button", { name: "Save", exact: true }).click();
  await expect(payment.getByRole("status").first()).toHaveText(`Saved. Applies to all payments with “${payee}”.`);
  await expect(button).toHaveText(category);
  if (isElsewhere) {
    await page.getByRole("link", { name: "Back to the account" }).click();
    await page.getByRole("link", { name: /1–30 September 2026/ }).click();
    await expect(button).toHaveText(category);
  }
});

test("questions are listed by topic, the most important first, and by person", async ({ page }) => {
  await page.goto("/check");
  // Other tests answer some of the other questions at the same time.
  const unproven = page.getByRole("heading", { level: 3, name: /^Balances Pica couldn't check/ });
  const trades = page.getByRole("heading", { level: 3, name: /^Purchases, sales/ });
  const [first, last] = [await unproven.boundingBox(), await trades.boundingBox()];
  expect(first?.y).toBeLessThan(last?.y ?? 0);
  const question = page.getByRole("listitem").filter({ hasText: "·· 4711" });
  const ofPerson = page.locator("div").filter({ has: page.getByRole("heading", { level: 4, name: "Anna" }) });
  await expect(ofPerson.filter({ has: question }).last()).toBeVisible();
});

test("new accounts of the same person are confirmed at once, except those deselected", async ({ page }, {
  project,
}) => {
  test.skip(project.name !== "desktop", "Both would answer the same questions");
  await page.goto("/check");
  const together = page.getByRole("group", { name: /new accounts probably belong to Beat/ });
  const other = together.getByRole("listitem").filter({ hasText: "·· 6420" });
  await expect(together.getByRole("button", { name: "Confirm 2 selected" })).toBeVisible();
  await expect(other.getByRole("button")).toHaveCount(0);
  await other.getByRole("checkbox").uncheck();
  await expect(other.getByRole("button", { name: "Leave the owner open" })).toBeVisible();
  await together.getByRole("button", { name: "Confirm 1 selected" }).click();
  await expect(page.getByRole("status").filter({ hasText: "You can change it under “Accounts”" })).toBeInViewport();
  await expect(together).toHaveCount(0);
  const asked = page.getByRole("listitem").filter({ hasText: "Whose is this account?" });
  await expect(asked.filter({ hasText: "·· 6420" })).toBeVisible();
  await expect(asked.filter({ hasText: "·· 1357" })).toHaveCount(0);
});

test("a question is answered with one click", async ({ page }, { project }) => {
  await page.goto("/check");
  const [about, answer, saved] =
    project.name === "desktop"
      ? ["Whose is this account?", "Anna (recommended)", "You can change it under “Accounts”"]
      : ["Is it the same account?", "Yes, the same account (recommended)", "Pica now knows both numbers"];
  // Another test leaves a new account of Beat's.
  const question = page
    .getByRole("listitem")
    .filter({ hasText: about })
    .filter({ hasText: /·· (4321|2468)/ });
  if (project.name !== "desktop") {
    await expect(question).toContainText("New account number: ·· 9753");
  }
  await question.getByRole("button", { name: answer }).click();
  await expect(page.getByRole("status").filter({ hasText: saved })).toBeInViewport();
  await expect(question).toHaveCount(0);
});

test("a balance after a gap is confirmed, or its import taken back", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would answer the same question");
  await page.goto("/check");
  const question = page
    .getByRole("listitem")
    .filter({ hasText: "·· 1234" })
    .filter({ hasText: "Is this balance right?" });
  // While the statement before is listed as missing, that is enough.
  await expect(page.getByRole("heading", { level: 2, name: "Missing statements" })).toBeVisible();
  await expect(question).toHaveCount(0);
  await page.locator("summary").filter({ hasText: "·· 1234" }).click();
  await page.getByRole("group", { name: "1–31 October 2026" }).getByRole("button", { name: "Doesn't exist" }).click();
  await expect(question.getByRole("definition")).toHaveText([/^CHF/, /^CHF/]);
  await expect(question.getByRole("term")).toHaveText([/^Before, on/, "On 30 November 2026"]);
  await expect(question).toContainText("Everything from this file is taken out of Pica");
  await expect(question.getByRole("button", { name: "No, that's wrong" })).toBeVisible();
  await question.getByRole("link", { name: "To the statement" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("November 2026");
  await page.goBack();
  await question.getByRole("button", { name: "Yes, that's right" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeInViewport();
  await expect(question).toHaveCount(0);
});

test("an answer is noted where somebody is, without moving the page", async ({ page }) => {
  // With a low window, the end of the list is far away. Nothing is stored, as other tests answer the same questions.
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 400, height: 420 });
  await page.route("**/api/flags**", (route) => route.fulfill({ json: {} }));
  await page.goto("/check");
  const answer = page.getByRole("button", { name: "Yes, that's right" }).first();
  await answer.scrollIntoViewIfNeeded();
  const place = await page.evaluate(() => window.scrollY);
  await answer.click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(place);
});

test("a payment that stands out says why, and leaves the list", async ({ page }, { project }) => {
  const [name, why] =
    project.name === "desktop"
      ? ["Velowerkstatt Muster", "there was already the same payment on 10 November 2026"]
      : ["Nebenkosten Musterstrasse", "no money ever went to Musterstrasse before"];
  await page.goto("/check");
  const payment = page.getByRole("listitem").filter({ hasText: name });
  await expect(payment).toContainText(why);
  await payment.getByRole("button", { name: "All right" }).click();
  await expect(page.getByRole("status").filter({ hasText: "no longer points out this payment" })).toBeInViewport();
  await expect(payment).toHaveCount(0);
});

test("the limits for payments that stand out can be changed, and set back", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would change the same limit");
  await page.goto("/check");
  await page.getByRole("link", { name: "Rules" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rules for alerts");
  // No made-up payment stands out by this one, as other tests look at those at the same time.
  const limit = page.getByLabel("Higher by at least this amount");
  const reset = page.getByRole("button", { name: "Restore defaults" });
  await expect(limit).toHaveValue("100");
  await expect(reset).toHaveCount(0);
  await limit.fill("250");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "These limits now apply" })).toBeInViewport();
  await page.reload();
  await expect(limit).toHaveValue("250");
  await reset.click();
  await expect(page.getByRole("status").filter({ hasText: "defaults apply again" })).toBeInViewport();
  await expect(limit).toHaveValue("100");
  await page.reload();
  await expect(limit).toHaveValue("100");
  await page.getByRole("main").getByRole("link", { name: "To check", exact: true }).click();
  await expect(page).toHaveURL("/check");
});

test("an account is pointed out below an amount somebody sets, until they say it is in order", async ({ page }, {
  project,
}) => {
  const [digits, other] = project.name === "desktop" ? ["2211", "50"] : ["8642", "99'999.50"];
  await page.goto("/check/rules");
  await page.getByRole("button", { name: "Add alert" }).click();
  const account = page.getByRole("combobox", { name: "Account", exact: true });
  await account.selectOption((await account.getByRole("option", { name: digits }).textContent()) ?? "");
  const amount = page.getByLabel(/^Amount in /);
  await amount.fill("viel");
  await page.locator("form").getByRole("button", { name: "Save" }).last().click();
  await expect(page.getByRole("alert").filter({ hasText: "with digits only" })).toBeVisible();
  await amount.fill(other);
  await page.locator("form").getByRole("button", { name: "Save" }).last().click();
  await expect(page.getByRole("status").filter({ hasText: "listed under “To check”" })).toBeInViewport();

  await page.goto("/check");
  const reached = page.getByRole("listitem").filter({ hasText: digits }).filter({ hasText: "Less than" });
  await expect(reached).toContainText("30 November 2026");
  await reached.getByRole("button", { name: "All right" }).click();
  await expect(page.getByRole("status").filter({ hasText: "with the next statement" })).toBeInViewport();
  await expect(reached).toHaveCount(0);

  await page.goto("/check/rules");
  const remove = page.getByRole("button", { name: new RegExp(`${digits}, Less than .*: remove alert`) });
  await remove.click();
  await expect(remove).toHaveCount(0);
});

test("a file that waits says what to do, and leaves the list", async ({ page }, { project }) => {
  const [name, what] =
    project.name === "desktop" ? ["scan0001.pdf", "The file is a picture"] : ["Foto.jpg", "This isn't a PDF"];
  await page.goto("/check");
  const file = page.getByRole("listitem").filter({ hasText: name });
  await expect(page.getByRole("group", { name: what }).getByRole("listitem").filter({ hasText: name })).toBeVisible();
  await file.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("status").filter({ hasText: `“${name}” is no longer on the list` })).toBeInViewport();
  await expect(file).toHaveCount(0);
});

test("a statement that doesn't exist isn't missed anymore, until the note is removed", async ({ page }, {
  project,
}) => {
  const month = project.name === "desktop" ? "1–31 August 2026" : "1–31 October 2026";
  await page.goto("/check");
  const old = page.getByRole("button", { name: "Show older ones" });
  if (await old.isVisible()) {
    await old.click();
  }
  await page.locator("summary").filter({ hasText: "·· 4321" }).click();
  const answers = page.getByRole("group", { name: month });
  await answers.getByRole("button", { name: "Doesn't exist" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Pica no longer looks for this statement" }),
  ).toBeInViewport();
  await expect(answers).toHaveCount(0);

  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 4321/ }).click();
  await page.getByRole("button", { name: `Remove “${month}: there is no statement”` }).click();
  await expect(page.getByText(`${month} is missing`)).toBeVisible();
});

test("missing statements can be filtered by person", async ({ page }) => {
  await page.goto("/check");
  const missing = page.locator("details");
  await expect(missing.filter({ hasText: "·· 3311" })).toHaveCount(1);
  await page.getByRole("group", { name: "Person" }).getByText("Beat", { exact: true }).click();
  await expect(missing.filter({ hasText: "·· 1357" })).toHaveCount(1);
  await expect(missing.filter({ hasText: "·· 3311" })).toHaveCount(0);
});

test("an import is undone only after asking, and the document says what to do next", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Both would undo the same one");
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 2468/ }).click();
  await page.getByRole("link", { name: /1–31 October 2026/ }).click();
  const undo = page.getByRole("button", { name: "Undo import" });
  const dialog = page.getByRole("dialog");
  await undo.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(undo).toBeEnabled();
  await undo.click();
  await dialog.getByRole("button", { name: "Undo" }).click();
  await expect(page).toHaveURL(/\/documents\//);
  await expect(page.getByText("Put it into the inbox")).toBeVisible();
  await expect(page.getByText("Import undone")).toBeVisible();
  await expect(undo).toHaveCount(0);
});

test("the documents are listed by kind, each with its history and a link to the original", async ({ page }) => {
  await page.goto("/");
  await openFromMenu(page, "Documents");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Documents");
  const files = page.getByRole("main").getByRole("listitem");
  await expect(files.filter({ hasText: "Account statement" }).first()).toBeVisible();
  await page.getByLabel("Type", { exact: true }).selectOption("Terms and conditions");
  await expect(files).toHaveCount(1);
  await files.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2026-03-01 Musterbank AGB.pdf");
  await expect(page.getByText("Banks/Musterbank/Documents/2026")).toBeVisible();
  await expect(page.getByText("Added to Pica")).toBeVisible();
  const link = page.getByRole("link", { name: /^Open in OneDrive/ });
  await expect(link).toHaveAttribute("href", /^https:\/\/onedrive\.live\.com\/\?id=0123456789ABCDEF%21s/);
});

test("a new number that somebody took for this account's can still be another's", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1357/ }).click();
  await page.getByRole("link", { name: /1–31 October 2026/ }).click();
  await page.getByRole("button", { name: "Belongs to another account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1–31 October 2026");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1–31 October 2026");
});

test("an unknown document is not found", async ({ page }) => {
  for (const id of [crypto.randomUUID(), "x"]) {
    expect((await page.goto(`/documents/${id}`))?.status()).toBe(404);
  }
});

test("an unknown statement is not found", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /·· 1234/ }).click();
  await expect(page.getByRole("heading", { name: "Statements" })).toBeVisible();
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
    await expect(page.getByRole("button", { name: "Doesn't exist" }).first()).toBeVisible();
    await page.goto("/accounts");
    await page.getByRole("link", { name: /·· 1357/ }).click();
    await page.getByRole("link", { name: /1–31 October 2026/ }).click();
    await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
    await expect(page.getByRole("button", { name: /undo|another account/i })).toHaveCount(0);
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
    await file.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("status").filter({ hasText: "is no longer on the list" })).toBeInViewport();
    await expect(file).toHaveCount(0);
  });
});
