import type { Category } from "@/lib/categories";
import { fromCents, toCents } from "@/lib/import/amounts";
import type { FlagKind, PendingReason } from "@/lib/import/document";
import { fileLabel, otherFiling, PENDING_FOLDER, statementFiling } from "@/lib/import/filing";
import type { Db } from "@/server/db/client";
import {
  absences,
  accountNumbers,
  accounts,
  banks,
  documents,
  exchangeRates,
  flags,
  importLog,
  payments,
  statements,
} from "@/server/db/schema";
import type { addSampleFamily } from "./sample-family";

type Row = [day: string, text: string, amount: string, payee?: string, category?: Category];

/** Made-up statements for the made-up family, with one of everything that can need a look. */
export async function addSampleFigures(db: Db, family: Awaited<ReturnType<typeof addSampleFamily>>) {
  const [bank] = await db.select({ id: banks.id }).from(banks);
  const [card] = await db
    .insert(accounts)
    .values({
      bankId: bank?.id ?? "",
      type: "card",
      lastDigits: "4321",
      currency: "CHF",
      fileLabel: fileLabel("card", "4321", "CHF"),
    })
    .returning({ id: accounts.id });

  const addDocument = async (values: Omit<typeof documents.$inferInsert, "onedriveId">) => {
    const id = crypto.randomUUID();
    await db
      .insert(documents)
      .values({ id, onedriveId: `file:///0123456789abcdef/0123456789ABCDEF!s${id.replaceAll("-", "")}`, ...values });
    await db.insert(importLog).values({ documentId: id, event: values.status, reason: values.reason });
    return id;
  };
  const addStatement = async (
    accountId: string,
    [bankName, label]: [string, string],
    month: string,
    opening: string,
    rows: Row[],
    { printedName = "Anna Muster", flag, number }: { printedName?: string; flag?: FlagKind; number?: string } = {},
  ) => {
    const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
    const days = { firstDay: `${month}-01`, lastDay };
    const documentId = await addDocument({ status: "filed", ...statementFiling(bankName, label, days) });
    const closing = fromCents(rows.reduce((sum, [, , amount]) => sum + toCents(amount), toCents(opening)));
    const statementId = crypto.randomUUID();
    const period = { ...days, opening, closing };
    await db
      .insert(statements)
      .values({ id: statementId, accountId, documentId, printedName, numbers: number ? [number] : [], ...period });
    if (rows.length > 0) {
      await db.insert(payments).values(
        rows.map(([day, text, amount, payee, category], position) => ({
          statementId,
          position,
          day,
          text,
          amount,
          payee,
          category,
        })),
      );
    }
    if (flag) {
      await db.insert(flags).values({ documentId, kind: flag });
    }
    if (number) {
      // New when it came, and confirmed since.
      await db.insert(accountNumbers).values({ fingerprint: number, accountId, documentId });
      await db.insert(flags).values({ documentId, kind: "new_number", answer: "same_account", answeredAt: new Date() });
    }
  };

  const everyday: [string, string] = ["Musterbank", "Privatkonto 1234 CHF"];
  // One from the year before. Somebody said that there are none in between.
  await addStatement(family.everyday, everyday, "2025-12", "3212.80", [["2025-12-18", "Bäckerei am Platz", "-12.80"]]);
  await db.insert(absences).values({ accountId: family.everyday, firstDay: "2026-01-01", lastDay: "2026-08-31" });
  await addStatement(family.everyday, everyday, "2026-09", "3200.00", [
    ["2026-09-01", "Nebenkosten Musterstrasse", "-1800.00", "Musterstrasse", "utilities"],
    ["2026-09-25", "Lohn Beispiel AG", "5250.50", "Beispiel", "income"],
    ["2026-09-25", "Kartenabrechnung 4321", "-120.00", undefined, "card_settlement"],
  ]);
  // October is missing.
  await addStatement(
    family.everyday,
    everyday,
    "2026-11",
    "5020.15",
    [
      ["2026-11-02", "Nebenkosten Musterstrasse", "-1800.00", "Musterstrasse", "utilities"],
      ["2026-11-14", "Laden an der Ecke", "-45.60", "Laden an der Ecke", "shopping"],
      ["2026-11-25", "Lohn Beispiel AG", "5250.50", "Beispiel", "income"],
    ],
    { flag: "gap_before" },
  );
  const [euro] = await db
    .insert(accounts)
    .values({
      bankId: bank?.id ?? "",
      holderId: "anna",
      type: "savings",
      lastDigits: "8642",
      currency: "EUR",
      fileLabel: fileLabel("savings", "8642", "EUR"),
    })
    .returning({ id: accounts.id });
  await addStatement(euro?.id ?? "", ["Musterbank", "Sparkonto 8642 EUR"], "2026-11", "2000.00", []);
  // Made up, like everything here.
  await db.insert(exchangeRates).values([
    { day: "2026-11-30", currency: "CHF", perEuro: "0.95" },
    { day: "2026-11-30", currency: "USD", perEuro: "1.25" },
  ]);
  const savings: [string, string] = ["Beispielbank", "Sparkonto 2468 CHF"];
  const beat = { printedName: "Beat Muster" };
  // August and September are missing.
  for (const month of ["2026-07", "2026-10"]) {
    await addStatement(family.beatPension, ["Beispielbank", "Vorsorgekonto 1357 CHF"], month, "30000.00", [], {
      ...beat,
      number: month === "2026-10" ? "sample" : undefined,
    });
  }
  await addStatement(family.beatSavings, savings, "2026-10", "12000.00", [], beat);
  await addStatement(family.beatSavings, savings, "2026-11", "12000.00", [["2026-11-30", "Zins", "10.25"]], {
    ...beat,
    flag: "new_number",
  });
  // August and October are missing.
  await addStatement(card?.id ?? "", ["Musterbank", "Kreditkarte 4321 CHF"], "2026-07", "-120.00", []);
  // The other side of the transfer from the everyday account.
  await addStatement(card?.id ?? "", ["Musterbank", "Kreditkarte 4321 CHF"], "2026-09", "-120.00", [
    ["2026-09-28", "Zahlung erhalten, danke", "120.00"],
  ]);
  const rows: Row[] = [["2026-11-20", "Bahnbillett", "-64.00", undefined, "transport"]];
  await addStatement(card?.id ?? "", ["Musterbank", "Kreditkarte 4321 CHF"], "2026-11", "-120.00", rows, {
    flag: "new_account",
  });

  const others = [
    { kind: "terms", title: "AGB", sender: "Musterbank", isBank: true, day: "2026-03-01" },
    { kind: "invoice", title: "Rechnung", sender: "Beispiel AG", isBank: false, day: "2026-10-12" },
  ] as const;
  for (const other of others) {
    const { name, folder } = otherFiling(other, null, "a.pdf");
    await addDocument({ name, folder, status: "filed", kind: other.kind, filedName: name, filedFolder: folder });
  }
  const waiting: [string, PendingReason][] = [
    ["scan0001.pdf", "scan"],
    ["Auszug Dezember.pdf", "locked"],
    ["Foto.jpg", "not_a_pdf"],
    ["Kontoauszug alt.pdf", "unreadable"],
  ];
  for (const [name, reason] of waiting) {
    await addDocument({ name, folder: PENDING_FOLDER, status: "pending", reason });
  }
}
