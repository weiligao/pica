/** The change history. Only triggers write it (`drizzle/0049_change-log.sql`), this only reads. */
import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { inEntries, type Change, type ChangeEntry, type Values } from "@/lib/changes";
import type { ChangeNames } from "@/lib/change-text";
import { asUser, type Db } from "@/server/db/client";
import {
  accounts,
  banks,
  changeLog,
  documents,
  holdings,
  payments,
  properties,
  statements,
  tenancies,
  users,
} from "@/server/db/schema";

const AT_ONCE = 100;

/** What these changes are about, as it is called now. What is no longer in Pica is missing. */
async function namesFor(db: Db, changes: Change[]): Promise<ChangeNames> {
  const ids = (of: (subject: Values, change: Change) => string | null | undefined) => [
    ...new Set(changes.flatMap((change) => of(change.subject, change) ?? [])),
  ];
  const idOf = (table: Change["table"], column: string) =>
    ids((subject, change) => (change.table === table ? subject.id : subject[column]));
  const paymentIds = ids(({ payment_id: id }) => id);
  const isins = ids(({ isin }) => isin);
  return {
    users: new Map((await db.select({ id: users.id, name: users.name }).from(users)).map((each) => [each.id, each])),
    accounts: new Map(
      (
        await db
          .select({
            id: accounts.id,
            name: accounts.name,
            type: accounts.type,
            lastDigits: accounts.lastDigits,
            currency: accounts.currency,
          })
          .from(accounts)
          .where(inArray(accounts.id, idOf("accounts", "account_id")))
      ).map((each) => [each.id, each]),
    ),
    banks: new Map(
      (
        await db
          .select({ id: banks.id, name: banks.name })
          .from(banks)
          .where(
            inArray(
              banks.id,
              ids(({ id }, { table }) => (table === "banks" ? id : null)),
            ),
          )
      ).map((each) => [each.id, each]),
    ),
    payments: new Map(
      (
        await db
          .select({
            id: payments.id,
            text: payments.text,
            payee: payments.payee,
            day: payments.day,
            amount: payments.amount,
            statementId: statements.id,
            accountId: accounts.id,
            currency: accounts.currency,
          })
          .from(payments)
          .innerJoin(statements, eq(statements.id, payments.statementId))
          .innerJoin(accounts, eq(accounts.id, statements.accountId))
          .where(inArray(payments.id, paymentIds))
      ).map((each) => [each.id, each]),
    ),
    payees: new Map(
      (
        await db
          .selectDistinctOn([sql`lower(${payments.payee})`], {
            key: sql<string>`lower(${payments.payee})`,
            name: sql<string>`${payments.payee}`,
          })
          .from(payments)
          .where(
            inArray(
              sql`lower(${payments.payee})`,
              ids(({ payee }) => payee),
            ),
          )
          .orderBy(sql`lower(${payments.payee})`, desc(payments.day), payments.id)
      ).map((each) => [each.key, each]),
    ),
    securities: new Map(
      (
        await db
          .selectDistinctOn([holdings.isin], { isin: sql<string>`${holdings.isin}`, name: holdings.name })
          .from(holdings)
          .where(inArray(holdings.isin, isins))
          .orderBy(holdings.isin, holdings.id)
      ).map((each) => [each.isin, each]),
    ),
    documents: new Map(
      (
        await db
          .select({ id: documents.id, name: documents.name })
          .from(documents)
          .where(inArray(documents.id, idOf("documents", "document_id")))
      ).map((each) => [each.id, each]),
    ),
    properties: new Map(
      (
        await db
          .select({ id: properties.id, name: properties.name })
          .from(properties)
          .where(inArray(properties.id, idOf("properties", "property_id")))
      ).map((each) => [each.id, each]),
    ),
    tenancies: new Map(
      (
        await db
          .select({ id: tenancies.id, name: tenancies.name })
          .from(tenancies)
          .where(inArray(tenancies.id, idOf("tenancies", "tenancy_id")))
      ).map((each) => [each.id, each]),
    ),
  };
}

/** What people changed, newest first, some at a time: everybody's or one person's, before an entry. */
export const changesFor = (
  userId: string,
  { person, before }: { person?: string; before?: number } = {},
): Promise<{ entries: ChangeEntry[]; names: ChangeNames; older: number | null }> =>
  asUser(userId, async (db) => {
    const found = await db
      .select({
        ...{ id: changeLog.id, at: changeLog.createdAt, userId: changeLog.userId, table: changeLog.table },
        ...{ action: changeLog.action, subject: changeLog.subject, fields: changeLog.fields },
        ...{ before: changeLog.before, after: changeLog.after },
        // With its microseconds, which a date in JavaScript loses.
        time: sql<string>`${changeLog.createdAt}::text`,
      })
      .from(changeLog)
      .where(
        and(
          person === undefined ? undefined : eq(changeLog.userId, person),
          before === undefined ? undefined : lt(changeLog.id, before),
        ),
      )
      .orderBy(desc(changeLog.id))
      .limit(AT_ONCE + 1);
    const next = found[AT_ONCE];
    const page = found.slice(0, AT_ONCE);
    // What was changed at once stays together, unless it alone is more than fits.
    const whole = page.filter(({ time }) => time !== next?.time);
    const rows = whole.length > 0 ? whole : page;
    const entries = inEntries(rows);
    const names = await namesFor(
      db,
      entries.flatMap(({ changes }) => changes),
    );
    return { entries, names, older: next ? (rows.at(-1)?.id ?? null) : null };
  });
