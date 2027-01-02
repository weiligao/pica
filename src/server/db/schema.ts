import "server-only";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { AccountType } from "@/lib/accounts";
import type { Interval } from "@/lib/amortization";
import type { AlertSide } from "@/lib/balance-alerts";
import type { Category } from "@/lib/categories";
import type { ChangeAction, ChangedTable, Values } from "@/lib/changes";
import type { TotalCurrency } from "@/lib/currency";
import type { HoldingClass } from "@/lib/holdings";
import type { RateKind, Share } from "@/lib/loans";
import type { PensionPer, Scenario } from "@/lib/pensions";
import type { ContactRole } from "@/lib/contacts";
import type { IndexCountry } from "@/lib/price-indexes";
import type { PropertyCountry, PropertyKind, ValueSource } from "@/lib/properties";
import type { LimitName, Suspicion } from "@/lib/suspicious";
import type { Canton } from "@/lib/taxes";
import type { TradeKind } from "@/lib/trades";
import type {
  DocumentStatus,
  OtherKind,
  FlagAnswer,
  FlagKind,
  ImportEvent,
  PendingReason,
  StatementKind,
} from "@/lib/import/document";
import type { OtherDocument } from "@/lib/import/filing";
import type { PrintedHoldings } from "@/lib/import/holdings";
import type { PrintedLoan } from "@/lib/import/loan";
import type { Period } from "@/lib/import/periods";
import type { PaymentNumberKind } from "@/lib/import/payment-numbers";
import type { FileRef } from "@/lib/import/statement";

/**
 * The database's tables. After a change: `npm run db:generate -- --name <what-it-does>` (skill `add-migration`).
 * Secrets such as session tokens are only stored as hashes, so that a copy of the database can't be used to sign in.
 */

const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => time("created_at").notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    /** Random; also the user handle in the passkey. */
    id: text("id").primaryKey(),
    /** What the others call this person. */
    name: text("name").notNull(),
    /** Who set Pica up: the only one to import and to change anything about accounts. */
    isOwner: boolean("is_owner").notNull().default(false),
    recoveryCodeHash: text("recovery_code_hash").notNull(),
    /** What totals are converted to for this person. */
    totalsCurrency: text("totals_currency").$type<TotalCurrency>().notNull().default("CHF"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("users_one_owner")
      .on(table.isOwner)
      .where(sql`${table.isOwner}`),
  ],
);

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const passkeys = pgTable(
  "passkeys",
  {
    /** The credential ID the browser sends, in base64url. */
    id: text("id").primaryKey(),
    userId: userId(),
    /** In base64url. */
    publicKey: text("public_key").notNull(),
    counter: bigint("counter", { mode: "number" }).notNull(),
    transports: text("transports")
      .array()
      .notNull()
      .default(sql`'{}'`),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.userId)],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: userId(),
    createdAt: createdAt(),
    expiresAt: time("expires_at").notNull(),
  },
  (table) => [index().on(table.userId)],
);

export const banks = pgTable(
  "banks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Where people sign in. Only ever typed in by a person: one from a document could lead to a copied page. */
    website: text("website"),
    createdAt: createdAt(),
  },
  (table) => [check("banks_website_https", sql`${table.website} LIKE 'https://%'`)],
);

/** A flat or a space in an underground garage, as people typed it in. */
export const properties = pgTable("properties", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: text("kind").$type<PropertyKind>().notNull(),
  country: text("country").$type<PropertyCountry>().notNull(),
  /** Null if nobody typed one in. */
  address: text("address"),
  /** Of its values. Never changed, as they would mean something else. */
  currency: text("currency").notNull(),
  createdAt: createdAt(),
});

/** Read and changed only through `src/server/accounts.ts`, which decides who may change what. ESLint checks it. */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bankId: uuid("bank_id")
      .notNull()
      .references(() => banks.id),
    type: text("type").$type<AccountType>().notNull(),
    /** Only to tell accounts apart on a page, not to recognize one. */
    lastDigits: text("last_digits").notNull(),
    currency: text("currency").notNull(),
    /** What its folder and files are called: as it was first imported, also if its type or name changes. */
    fileLabel: text("file_label").notNull(),
    /** Whose money it is, only for sorting and totals. Null while nobody has said, or after they are deleted. */
    holderId: text("holder_id").references(() => users.id, { onDelete: "set null" }),
    /** Chosen by a person; without one, the type's name is shown. */
    name: text("name"),
    /** For a pension fund or an insurance: whether its holder plans to take the capital instead of the pension. */
    takesCapital: boolean("takes_capital").notNull().default(false),
    createdAt: createdAt(),
    /** Unused, see the end of this file. */
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    visibility: text("visibility"),
  },
  (table) => [index().on(table.userId), index().on(table.holderId), unique().on(table.bankId, table.fileLabel)],
);

const accountId = () =>
  uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" });

/** How an account is recognized: a keyed hash of each number printed for it, never the number itself. */
export const accountNumbers = pgTable(
  "account_numbers",
  {
    fingerprint: text("fingerprint").primaryKey(),
    accountId: accountId(),
    /** The document that brought it, so that it can be taken back if it was another account's. */
    documentId: uuid("document_id").references((): AnyPgColumn => documents.id),
    /** The last four, for who is asked about a new one. Null for those from before, and if it is made of a name. */
    lastDigits: text("last_digits"),
    /** If it is an IBAN: its hash as in `payment_numbers`, whatever the currency. Null until a document showed it. */
    iban: text("iban"),
  },
  (table) => [index().on(table.accountId)],
);

/** An imported file. The original stays in OneDrive; Pica keeps no copy. */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stays the same when the file is renamed or moved. */
    onedriveId: text("onedrive_id").notNull().unique(),
    /** SHA-256 of the file. Null if it never reached Pica, such as a broken one. */
    fingerprint: text("fingerprint"),
    /** Name and folder as last known; either can change at any time. */
    name: text("name").notNull(),
    folder: text("folder").notNull(),
    status: text("status").$type<DocumentStatus>().notNull(),
    /** Why it is pending, as a key. */
    reason: text("reason").$type<PendingReason>(),
    /** What a document is that was only filed, and where it belongs. Null for statements, and while nobody knows. */
    kind: text("kind").$type<OtherKind>(),
    filedName: text("filed_name"),
    filedFolder: text("filed_folder"),
    /** Whether the numbers of its payments were read. Not for those imported before Pica kept any. */
    hasNumbers: boolean("has_numbers").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      "documents_kind_has_place",
      sql`(${table.kind} IS NULL) = (${table.filedName} IS NULL) AND (${table.kind} IS NULL) = (${table.filedFolder} IS NULL)`,
    ),
    index().on(table.fingerprint),
    check("documents_pending_has_reason", sql`(${table.status} = 'pending') = (${table.reason} IS NOT NULL)`),
  ],
);

const documentId = () =>
  uuid("document_id")
    .notNull()
    .references(() => documents.id, { onDelete: "cascade" });
/** An amount in the account's currency. A string in code, never a number. */
const amount = (name: string) => numeric(name, { precision: 18, scale: 2 });

/**
 * What an account was worth on its last day: every document that says so is one, and counts once. Deleting it takes
 * along all that was in it.
 */
export const statements = pgTable(
  "statements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: accountId(),
    /** One document can have statements of several accounts. */
    documentId: documentId(),
    /** What is in it, whatever the account's type: a pension account can have each. */
    kind: text("kind").$type<StatementKind>().notNull().default("movements"),
    /** The same as the last day, and without an opening balance, if it is only about one day. */
    firstDay: date("first_day").notNull(),
    lastDay: date("last_day").notNull(),
    opening: amount("opening"),
    closing: amount("closing").notNull(),
    /** Whose name the bank printed, to help choose the account's holder. */
    printedName: text("printed_name"),
    /** The fingerprints of the account numbers printed in full, to find it again if one was another account's. */
    numbers: text("numbers").array().notNull().default([]),
    createdAt: createdAt(),
  },
  (table) => [
    unique().on(table.accountId, table.firstDay, table.lastDay),
    index().on(table.documentId),
    check("statements_period", sql`${table.firstDay} <= ${table.lastDay}`),
    check("statements_movements_have_opening", sql`(${table.kind} = 'movements') = (${table.opening} IS NOT NULL)`),
    check("statements_others_are_one_day", sql`${table.kind} = 'movements' OR ${table.firstDay} = ${table.lastDay}`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    statementId: uuid("statement_id")
      .notNull()
      .references(() => statements.id, { onDelete: "cascade" }),
    /** Its place on the statement, from 0. */
    position: integer("position").notNull(),
    day: date("day").notNull(),
    /** Negative for money that left the account. */
    amount: amount("amount").notNull(),
    /** What the bank printed, with long numbers shortened. */
    text: text("text").notNull(),
    /** Who got the money or sent it, and what it was for, as Claude read it. Null if it couldn't tell. */
    payee: text("payee"),
    category: text("category").$type<Category>(),
  },
  (table) => [unique().on(table.statementId, table.position), index().on(table.day)],
);

/**
 * Who a payment was with and what for, as keyed hashes of the numbers the bank printed: `text` has only their last four
 * digits. They can suggest what belongs together, but decide nothing: several payees can share an account.
 */
export const paymentNumbers = pgTable(
  "payment_numbers",
  {
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    kind: text("kind").$type<PaymentNumberKind>().notNull(),
    fingerprint: text("fingerprint").notNull(),
  },
  (table) => [primaryKey({ columns: [table.paymentId, table.kind, table.fingerprint] }), index().on(table.fingerprint)],
);

/** What an account held on the day of its statement. */
export const holdings = pgTable(
  "holdings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    statementId: uuid("statement_id")
      .notNull()
      .references(() => statements.id, { onDelete: "cascade" }),
    /** Its place on the statement, from 0. */
    position: integer("position").notNull(),
    name: text("name").notNull(),
    /** The international number of a security. Not every position has one. */
    isin: text("isin"),
    /** What it invests in, as Claude read it. */
    class: text("class").$type<HoldingClass>().notNull(),
    /** How many, a bond's nominal value, or an amount of cash. With the decimals printed, like the price. */
    units: numeric("units"),
    price: numeric("price"),
    /** Of the price, or of the cash. */
    currency: text("currency").notNull(),
    isPriceInPercent: boolean("is_price_in_percent").notNull(),
    /** As it counts, in the account's currency and with accrued interest. */
    value: amount("value").notNull(),
    /** The part of the value that is interest since a bond's last payment. */
    accruedInterest: amount("accrued_interest"),
    /** What one cost, as printed. Nothing proves it, so it is in no total. */
    purchasePrice: numeric("purchase_price"),
    /** The last digits of the account this cash is on. It has statements of its own, so it isn't in the closing value. */
    ownAccount: text("own_account"),
  },
  (table) => [unique().on(table.statementId, table.position)],
);

/**
 * What happened in a depot, one row for each purchase, sale, payout or fee a document has. `holdings` says what it held.
 * Read through `src/server/trades.ts`: two documents can have the same trade.
 */
export const trades = pgTable(
  "trades",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: accountId(),
    documentId: documentId(),
    /** Its place in the document, from 0. */
    position: integer("position").notNull(),
    kind: text("kind").$type<TradeKind>().notNull(),
    /** Of the trade. For income when it was paid, for a fee the last day it is for. */
    day: date("day").notNull(),
    /** The security; for a fee, what it is for. */
    name: text("name").notNull(),
    isin: text("isin"),
    /** How many, or a bond's nominal value. For income, how many it was paid for. */
    units: numeric("units"),
    price: numeric("price"),
    /** Of the price. */
    currency: text("currency").notNull(),
    isPriceInPercent: boolean("is_price_in_percent").notNull(),
    /** What was paid or received, after the three below. Null for units that came or went without money. */
    amount: amount("amount"),
    /** Of the amount and the three below. It can be another than the account's. */
    amountCurrency: text("amount_currency").notNull(),
    /** What the trade cost, with stamp duty. For a fee, all of it. */
    fees: amount("fees").notNull(),
    /** The Swiss withholding tax, apart from any other, as in a tax return. */
    swissTax: amount("swiss_tax").notNull(),
    otherTax: amount("other_tax").notNull(),
    /** A keyed hash of the order's number, to tell two alike apart. */
    reference: text("reference"),
  },
  (table) => [
    unique().on(table.documentId, table.position),
    index().on(table.accountId),
    check(
      "trades_amount",
      sql`${table.amount} IS NOT NULL OR ${table.kind} IN ('transfer_in', 'transfer_out', 'exchange_in', 'exchange_out')`,
    ),
    check("trades_not_negative", sql`least(${table.amount}, ${table.fees}, ${table.swissTax}, ${table.otherTax}) >= 0`),
  ],
);

/** What a statement says besides the value, as printed. Only to show: nothing proves it. */
export const terms = pgTable("terms", {
  statementId: uuid("statement_id")
    .primaryKey()
    .references(() => statements.id, { onDelete: "cascade" }),
  /** These three in the year up to its day; for a loan, the interest that has to be paid, from `interestFrom`. */
  paidIn: amount("paid_in"),
  /** What a state added, as for a Riester contract. */
  allowances: amount("allowances"),
  /** With other returns. */
  interest: amount("interest"),
  /** For a life insurance that prints it apart from the surrender value. The closing value includes it. */
  surplus: amount("surplus"),
  /** The rest only for a loan, except `rate` and `fixedUntil`, which a time deposit has, too. */
  interestFrom: date("interest_from"),
  interestTo: date("interest_to"),
  /** A year, in percent. */
  rate: numeric("rate"),
  rateKind: text("rate_kind").$type<RateKind>(),
  /** What the bank adds to SARON, a year and in percent. `rate` includes it. */
  margin: numeric("margin"),
  fixedUntil: date("fixed_until"),
  /** What had to be paid back. The closing value is the debt before that. */
  repayment: amount("repayment"),
  fees: amount("fees"),
  /** Interest, repayment and fees together, as somebody paid it. */
  amountDue: amount("amount_due"),
  dueDay: date("due_day"),
});

/** Who owes a loan, as a document names them. */
export const borrowers = pgTable(
  "borrowers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    statementId: uuid("statement_id")
      .notNull()
      .references(() => statements.id, { onDelete: "cascade" }),
    /** Its place in the document, from 0. */
    position: integer("position").notNull(),
    /** As printed. It doesn't say which person in Pica that is. */
    name: text("name").notNull(),
    /** Their share of the debt as a fraction, if printed: then all of a statement have one, and are one together. */
    numerator: integer("numerator"),
    denominator: integer("denominator"),
  },
  (table) => [
    unique().on(table.statementId, table.position),
    check("borrowers_share", sql`(${table.numerator} IS NULL) = (${table.denominator} IS NULL)`),
    check("borrowers_share_of_one", sql`${table.numerator} > 0 AND ${table.numerator} <= ${table.denominator}`),
  ],
);

/**
 * Somebody who owns or owes a part without having access to Pica: of the family, or from outside. Deleted once nothing
 * names them anymore.
 */
export const coOwners = pgTable("co_owners", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Whether their part counts in the family's totals. */
  isFamily: boolean("is_family").notNull(),
});

const propertyId = () =>
  uuid("property_id")
    .notNull()
    .references(() => properties.id, { onDelete: "cascade" });

/** What a mortgage is for. Often several, such as a flat and its space in the garage, all with the same currency. */
export const mortgageProperties = pgTable(
  "mortgage_properties",
  {
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    propertyId: propertyId(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.propertyId] }), index().on(table.propertyId)],
);

/** Who owns how much of a property from a day on, until the next day there are some. All of one day are one together. */
export const propertyShares = pgTable(
  "property_shares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: propertyId(),
    firstDay: date("first_day").notNull(),
    /** Somebody who signs in, or a co-owner. Neither while it is open, as after a user is deleted. */
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    coOwnerId: uuid("co_owner_id").references(() => coOwners.id),
    /** As a fraction, as land registers have them and a third isn't exact in percent. */
    numerator: integer("numerator").notNull(),
    denominator: integer("denominator").notNull(),
  },
  (table) => [
    index().on(table.propertyId),
    index().on(table.userId),
    index().on(table.coOwnerId),
    check("property_shares_one_owner", sql`${table.userId} IS NULL OR ${table.coOwnerId} IS NULL`),
    check("property_shares_of_one", sql`${table.numerator} > 0 AND ${table.numerator} <= ${table.denominator}`),
  ],
);

/** What a property was worth on a day, as somebody typed it in. It counts until the next one. */
export const propertyValues = pgTable(
  "property_values",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: propertyId(),
    day: date("day").notNull(),
    value: amount("value").notNull(),
    source: text("source").$type<ValueSource>().notNull(),
  },
  (table) => [unique().on(table.propertyId, table.day), check("property_values_positive", sql`${table.value} > 0`)],
);

/** Null if somebody said that it belongs to none: then this is the only row. */
const chosenProperty = () => uuid("property_id").references(() => properties.id, { onDelete: "cascade" });
/** How much of it belongs to this property, compared with the others. It matters only if there are several. */
const weight = () => amount("weight").notNull().default("1.00");

/** Which properties all payments with a payee belong to, also later ones. Several for one rent for a flat and its space. */
export const payeeProperties = pgTable(
  "payee_properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** As in `payeeCategories`. */
    payee: text("payee").notNull(),
    propertyId: chosenProperty(),
    weight: weight(),
  },
  (table) => [
    unique().on(table.payee, table.propertyId).nullsNotDistinct(),
    index().on(table.propertyId),
    check("payee_properties_weight", sql`${table.weight} > 0`),
  ],
);

/** The same for a single payment. Counts most. */
export const paymentProperties = pgTable(
  "payment_properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    propertyId: chosenProperty(),
    weight: weight(),
  },
  (table) => [
    unique().on(table.paymentId, table.propertyId).nullsNotDistinct(),
    index().on(table.propertyId),
    check("payment_properties_weight", sql`${table.weight} > 0`),
  ],
);

/** What the yearly statement of a property's manager and the tax office's letters say, typed in. It changes no other figure. */
export const propertyYears = pgTable(
  "property_years",
  {
    propertyId: propertyId(),
    year: integer("year").notNull(),
    additionalCosts: amount("additional_costs"),
    /** Paid into the renewal fund in that year. */
    fundPaid: amount("fund_paid"),
    /** What is in it for this property at the end of the year. */
    fundBalance: amount("fund_balance"),
    /** The official value for the wealth tax at the end of the year. */
    taxValue: amount("tax_value"),
    /** What the home would bring in rent, which Switzerland taxes as income if the owners live in it. */
    rentalValue: amount("rental_value"),
  },
  (table) => [
    primaryKey({ columns: [table.propertyId, table.year] }),
    check(
      "property_years_any",
      sql`num_nonnulls(${table.additionalCosts}, ${table.fundPaid}, ${table.fundBalance}, ${table.taxValue}, ${table.rentalValue}) > 0`,
    ),
  ],
);

/** Whom to reach about a property, whoever rents it. Somebody types it in, and it stays until somebody removes it. */
export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: propertyId(),
    role: text("role").$type<ContactRole>().notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
  },
  (table) => [index().on(table.propertyId)],
);

/** Which filed documents are about which property. One can be about several, such as a contract for a flat and its space. */
export const propertyDocuments = pgTable(
  "property_documents",
  { propertyId: propertyId(), documentId: documentId() },
  (table) => [primaryKey({ columns: [table.propertyId, table.documentId] }), index().on(table.documentId)],
);

/**
 * Who rents one or several properties, all with the same currency, and since when. Somebody types it in. Phone and
 * e-mail are deleted once an ended one is settled; the rest stays as the history.
 */
export const tenancies = pgTable(
  "tenancies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstDay: date("first_day").notNull(),
    /** Null while nobody knows. */
    lastDay: date("last_day"),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
  },
  (table) => [check("tenancies_period", sql`${table.lastDay} >= ${table.firstDay}`)],
);

const tenancyId = () =>
  uuid("tenancy_id")
    .notNull()
    .references(() => tenancies.id, { onDelete: "cascade" });

/** What a tenancy pays a month for a property from a day on, until its next one. Its first says that it is rented. */
export const rents = pgTable(
  "rents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenancyId: tenancyId(),
    propertyId: propertyId(),
    firstDay: date("first_day").notNull(),
    net: amount("net").notNull(),
    /** What comes on top for additional costs. Null if nothing does. */
    additionalCosts: amount("additional_costs"),
    /** An index rent: the month whose price index the net rent is based on, such as "2022-03". Otherwise null. */
    indexMonth: text("index_month"),
  },
  (table) => [
    unique().on(table.tenancyId, table.propertyId, table.firstDay),
    index().on(table.propertyId),
    check("rents_not_negative", sql`${table.net} >= 0 AND ${table.additionalCosts} > 0`),
    check("rents_index_month", sql`${table.indexMonth} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
);

/** A tenancy's deposit, as somebody typed it in. It is the tenant's money, so it counts in no total. */
export const deposits = pgTable(
  "deposits",
  {
    tenancyId: uuid("tenancy_id")
      .primaryKey()
      .references(() => tenancies.id, { onDelete: "cascade" }),
    agreed: amount("agreed").notNull(),
    bank: text("bank"),
    /** Whether the account is in the tenant's name. */
    isTenants: boolean("is_tenants").notNull(),
    paidOn: date("paid_on"),
    returnedOn: date("returned_on"),
    /** The latest one known, and its day. */
    balance: amount("balance"),
    balanceDay: date("balance_day"),
  },
  (table) => [
    check("deposits_agreed", sql`${table.agreed} > 0`),
    check("deposits_returned_after_paid", sql`${table.returnedOn} IS NULL OR ${table.paidOn} <= ${table.returnedOn}`),
    check("deposits_balance_has_day", sql`(${table.balance} IS NULL) = (${table.balanceDay} IS NULL)`),
  ],
);

/** Who a name printed for a loan is, as somebody chose once for all its documents. */
export const borrowerPeople = pgTable(
  "borrower_people",
  {
    accountId: accountId(),
    /** As in `borrowers`. */
    name: text("name").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    coOwnerId: uuid("co_owner_id").references(() => coOwners.id),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.name] }),
    index().on(table.userId),
    index().on(table.coOwnerId),
    check("borrower_people_one", sql`(${table.userId} IS NULL) <> (${table.coOwnerId} IS NULL)`),
  ],
);

/** How a mortgage or loan is to be paid back, typed in by a person. It changes no debt. */
export const amortizationPlans = pgTable(
  "amortization_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: accountId(),
    /** The first payment. It counts until the next plan of the account starts, or its own last day. */
    firstDay: date("first_day").notNull(),
    lastDay: date("last_day"),
    every: text("every").$type<Interval>().notNull(),
    amount: amount("amount").notNull(),
    /** Yearly, in percent, only if the amount includes interest. */
    rate: numeric("rate"),
  },
  (table) => [
    unique().on(table.accountId, table.firstDay),
    check("amortization_plans_days", sql`${table.firstDay} <= ${table.lastDay}`),
    check("amortization_plans_amount", sql`${table.amount} > 0`),
    // Interest is only known until the rate isn't fixed anymore.
    check("amortization_plans_rate", sql`${table.rate} IS NULL OR ${table.lastDay} IS NOT NULL`),
  ],
);

/** A single repayment of a mortgage or loan that somebody plans, typed in by a person. It changes no debt. */
export const extraRepayments = pgTable(
  "extra_repayments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: accountId(),
    day: date("day").notNull(),
    amount: amount("amount").notNull(),
  },
  (table) => [unique().on(table.accountId, table.day), check("extra_repayments_amount", sql`${table.amount} > 0`)],
);

/** The interest and the last day of a time deposit, typed in by a person, as not every statement prints them. */
export const timeDepositTerms = pgTable("time_deposit_terms", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  /** A year, in percent. */
  rate: numeric("rate"),
  lastDay: date("last_day").notNull(),
});

/** What a document expects its holder to get at an age, in the account's currency. Never part of what they have. */
export const expectedPensions = pgTable(
  "expected_pensions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    statementId: uuid("statement_id")
      .notNull()
      .references(() => statements.id, { onDelete: "cascade" }),
    /** In months, as it can start between two birthdays. */
    ageMonths: integer("age_months").notNull(),
    /** Whether the document calls it the ordinary age to retire. */
    isRegularAge: boolean("is_regular_age").notNull(),
    /** There can be several forecasts for an age. */
    scenario: text("scenario").$type<Scenario>().notNull(),
    /** The yearly interest or return assumed, in percent. */
    rate: numeric("rate"),
    pension: amount("pension"),
    per: text("per").$type<PensionPer>(),
    /** Instead of the pension, all at once. */
    capital: amount("capital"),
  },
  (table) => [
    unique().on(table.statementId, table.ageMonths, table.scenario, table.rate).nullsNotDistinct(),
    check("expected_pensions_something", sql`${table.pension} IS NOT NULL OR ${table.capital} IS NOT NULL`),
    check("expected_pensions_per", sql`(${table.pension} IS NULL) = (${table.per} IS NULL)`),
  ],
);

/** What ESMA's register says about the securities somebody holds. Looked up once a day, never while somebody waits. */
export const instruments = pgTable("instruments", {
  isin: text("isin").primaryKey(),
  /** The code it is classified by (ISO 10962). Null if the register doesn't have it. */
  cfi: text("cfi"),
  /** What that says it invests in. Null if it doesn't tell. */
  class: text("class").$type<HoldingClass>(),
  lookedUpOn: date("looked_up_on").notNull(),
});

/** What somebody chose as the class of a security, in every account and statement. Counts most. */
export const holdingClasses = pgTable("holding_classes", {
  isin: text("isin").primaryKey(),
  class: text("class").$type<HoldingClass>().notNull(),
});

/** What somebody chose for every payment with a payee, also later ones. Counts more than Claude's suggestion. */
export const payeeCategories = pgTable("payee_categories", {
  /** In lower case, by Postgres's `lower`. */
  payee: text("payee").primaryKey(),
  category: text("category").$type<Category>().notNull(),
});

/** What somebody chose for a single payment. Counts most. */
export const paymentCategories = pgTable("payment_categories", {
  paymentId: uuid("payment_id")
    .primaryKey()
    .references(() => payments.id, { onDelete: "cascade" }),
  category: text("category").$type<Category>().notNull(),
});

/**
 * Payments of somebody's work expenses: what they paid for their employer, or, if money came in, what the employer paid
 * back. Neither is the family's spending or income.
 */
export const companyExpenses = pgTable(
  "company_expenses",
  {
    paymentId: uuid("payment_id")
      .primaryKey()
      .references(() => payments.id, { onDelete: "cascade" }),
    /** Whether somebody said that it was paid back. What a repayment shows is worked out, not stored. */
    isRepaid: boolean("is_repaid").notNull().default(false),
    /** The salary it was paid back with: that part of it is no income. Without that salary, it is open again. */
    salaryId: uuid("salary_id").references(() => payments.id, { onDelete: "set null" }),
  },
  (table) => [
    index().on(table.salaryId),
    check("company_expenses_repaid_once", sql`NOT ${table.isRepaid} OR ${table.salaryId} IS NULL`),
  ],
);

/** What somebody looked at among the payments that stand out, and found in order. */
export const paymentChecks = pgTable(
  "payment_checks",
  {
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    /** Why it stood out. For another reason it still can. */
    kind: text("kind").$type<Suspicion>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.paymentId, table.kind] })],
);

/** The limits for payments that stand out, as somebody changed them for the whole family. Only those that aren't the usual ones. */
export const suspicionLimits = pgTable("suspicion_limits", {
  /** A key from `LIMITS`. */
  name: text("name").$type<LimitName>().primaryKey(),
  /** Days, a factor, or an amount in the payment's own currency. */
  value: integer("value").notNull(),
});

/** What somebody wants to be told about an account's balance. */
export const balanceAlerts = pgTable("balance_alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: accountId(),
  side: text("side").$type<AlertSide>().notNull(),
  /** In the account's currency. */
  amount: amount("amount").notNull(),
  /** The day of the balance that somebody last said was in order. A later one is pointed out again. */
  seenDay: date("seen_day"),
  createdAt: createdAt(),
});

/**
 * The import log: every step of every document, in order. The database itself refuses to change or delete an entry, for
 * every role, and to delete a document that has some.
 */
export const importLog = pgTable(
  "import_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "restrict" }),
    /** What happened: a new status, or that its statements were taken back. */
    event: text("event").$type<ImportEvent>().notNull(),
    /** Why, as a key. */
    reason: text("reason").$type<PendingReason>(),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.documentId)],
);

/**
 * The change history: what people changed, in order. Only a trigger on each table they can change writes it
 * (`drizzle/0049_change-log.sql`), and the database refuses to change or delete an entry.
 */
export const changeLog = pgTable("change_log", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  /** The same for all that was changed at once. */
  createdAt: createdAt(),
  /** Who. Not a reference, as the entry stays once they are removed. */
  userId: text("user_id").notNull(),
  table: text("table_name").$type<ChangedTable>().notNull(),
  action: text("action").$type<ChangeAction>().notNull(),
  /** Which row it was, by the columns that say so. */
  subject: jsonb("subject").$type<Values>().notNull(),
  /** The columns an update changed. */
  fields: text("fields").array().notNull(),
  /** Their values. Left out for what Pica promises to forget, such as about properties and people. */
  before: jsonb("before").$type<Values>().notNull(),
  after: jsonb("after").$type<Values>().notNull(),
});

/** What stood out in a document ("Bitte prüfen"). The figures already count. */
export const flags = pgTable(
  "flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: documentId(),
    /** Which of the document's accounts it is about. Null for older ones, whose documents have only one. */
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
    /** What stood out and what somebody answered, as keys. */
    kind: text("kind").$type<FlagKind>().notNull(),
    answer: text("answer").$type<FlagAnswer>(),
    createdAt: createdAt(),
    answeredAt: time("answered_at"),
  },
  (table) => [
    index().on(table.documentId),
    index().on(table.accountId),
    check("flags_answered", sql`(${table.answer} IS NULL) = (${table.answeredAt} IS NULL)`),
  ],
);

/** Somebody said that the bank has no statement for these days, or, without a last day, that no more will come. */
export const absences = pgTable(
  "absences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: accountId(),
    firstDay: date("first_day").notNull(),
    lastDay: date("last_day"),
    createdAt: createdAt(),
  },
  (table) => [
    unique().on(table.accountId, table.firstDay, table.lastDay).nullsNotDistinct(),
    check("absences_period", sql`${table.firstDay} <= ${table.lastDay}`),
  ],
);

/** The European Central Bank's reference rates, for totals in one currency. Public, and never changed once stored. */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    /** Working days only. */
    day: date("day").notNull(),
    currency: text("currency").notNull(),
    /** How much of it one euro costs. A string in code, never a number. */
    perEuro: numeric("per_euro", { precision: 18, scale: 6 }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.currency] }),
    check("exchange_rates_positive", sql`${table.perEuro} > 0`),
  ],
);

/** Official consumer price indexes, for index rents. Public, and never changed once stored. */
export const priceIndexes = pgTable(
  "price_indexes",
  {
    country: text("country").$type<IndexCountry>().notNull(),
    /** When the index was 100: a month such as "2020-12", or a year. */
    base: text("base").notNull(),
    /** Such as "2026-11". */
    month: text("month").notNull(),
    /** A string in code, never a number. */
    value: numeric("value", { precision: 6, scale: 1 }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.country, table.base, table.month] }),
    check("price_indexes_positive", sql`${table.value} > 0`),
  ],
);

/** Enough to recognize a number, and to find it in a document, without keeping it. */
export interface NumberMark {
  fingerprint: string;
  length: number;
  end: string;
}

interface PreparedAccount {
  file: FileRef;
  bank: string;
  numbers: NumberMark[];
  /** No number is printed, so the only mark in `numbers` stands for the holder's name. */
  isByName: boolean;
  /** Which part of the account, if that has no number of its own. Only until its document arrives. */
  partName?: string | null;
  /** Left out in readings from before there were parts. */
  isPart?: boolean;
  /** Up to eight, or four or none if the document doesn't print more. */
  lastDigits: string;
  type: AccountType;
  currency: string;
  printedName: string | null;
  /** With the figures as printed. */
  expectedPensions: {
    ageMonths: number;
    isRegularAge: boolean;
    scenario: Scenario;
    rate: string | null;
    pension: string | null;
    per: PensionPer | null;
    capital: string | null;
  }[];
}

interface PreparedMovements extends PreparedAccount, Period {
  kind: "movements";
  /** The exact total of a card's bill, if its closing balance is that rounded to 5 centimes. */
  beforeRounding: string | null;
  /** Whether the document prints them. Left out in readings from before they could be missing. */
  isOpeningPrinted?: boolean;
  isStartPrinted?: boolean;
  /** What the bill prints instead of it: the exact total of each card. */
  cardTotals?: string[];
  payments: { day: string; amount: string; text: string; payee: string | null; category: Category | null }[];
  /** Only for a time deposit whose statement prints them. */
  terms?: { rate: string | null; fixedUntil: string | null };
}

export interface PreparedHoldings extends PreparedAccount, Omit<Period, "opening"> {
  kind: "holdings";
  opening: null;
  holdings: Omit<typeof holdings.$inferInsert, "id" | "statementId" | "position">[];
  /** What the document must contain, besides the account's number. */
  printed: PrintedHoldings & { numbers: { mark: NumberMark; currency: string }[] };
  /** What `checkHoldings` says about the values. */
  isProven: boolean;
  isConverted: boolean;
}

export interface PreparedValue extends PreparedAccount, Omit<Period, "opening"> {
  kind: "value";
  opening: null;
  terms: Record<"paidIn" | "allowances" | "interest" | "surplus", string | null>;
  /** All that the document must contain, as printed. */
  figures: (string | null)[];
}

export interface PreparedLoan extends PreparedAccount, Omit<Period, "opening"> {
  kind: "loan";
  opening: null;
  terms: Omit<typeof terms.$inferInsert, "statementId" | "paidIn" | "allowances" | "surplus">;
  borrowers: { name: string; share: Share | null }[];
  printed: PrintedLoan;
  /** What `checkLoan` says about the figures. */
  isProven: boolean;
}

/** A checked reading that waits for its document. Never with a full account number. */
export type PreparedStatement = PreparedMovements | PreparedHoldings | PreparedValue | PreparedLoan;

/** The same for purchases, sales, payouts and fees of a depot. */
export interface PreparedTrades {
  kind: "trades";
  file: FileRef;
  bank: string;
  /** Of the depot, one for each currency it can have, as the document may only name that of the trade. */
  numbers: { mark: NumberMark; currency: string }[];
  /** Only if no number is printed in full. */
  lastDigits: string | null;
  document: OtherDocument;
  trades: Omit<typeof trades.$inferInsert, "id" | "accountId" | "documentId" | "position">[];
  printed: PrintedHoldings;
  /** The numbers of the orders. */
  references: NumberMark[];
  /** What `checkTrades` says about the amounts. */
  isProven: boolean;
  isConverted: boolean;
}

/** A dry run of the import, while it is on: a row means that nothing is imported. */
export const dryRuns = pgTable("dry_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: createdAt(),
});

/** Where Claude finds the inbox, as paths from the top of the family's storage. One row at most. */
export const importFolders = pgTable(
  "import_folders",
  {
    id: boolean("id").primaryKey().default(true),
    folder: text("folder"),
    /** Null: the same as for a real import. */
    dryRunFolder: text("dry_run_folder"),
  },
  (table) => [check("import_folders_one_row", sql`${table.id}`)],
);

/** A checked statement, and what somebody has to look at though it counts. */
export interface Part {
  statement: PreparedStatement;
  doubts: FlagKind[];
}

/** What a person's retirement forecast starts from, typed in. Amounts are a month, in today's money. */
export const retirementPlans = pgTable(
  "retirement_plans",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    birthYear: integer("birth_year").notNull(),
    retirementAge: integer("retirement_age").notNull(),
    /** Until which age the money has to last. */
    lastAge: integer("last_age").notNull(),
    /** Of the amounts, except the state pensions. */
    currency: text("currency").$type<TotalCurrency>().notNull(),
    spending: amount("spending").notNull(),
    /** The part of the spending for health insurance. Null if it is unknown, or none. */
    healthPremium: amount("health_premium"),
    saving: amount("saving").notNull(),
    otherIncome: amount("other_income").notNull(),
    /** In CHF. Null while it is unknown. */
    ahv: amount("ahv"),
    /** From when on. Null for the ordinary age, also below. */
    ahvAge: integer("ahv_age"),
    /** In EUR. Null without one. */
    germanPension: amount("german_pension"),
    germanPensionAge: integer("german_pension_age"),
    /** From a pension fund or a former employer, already being paid. Null without one. */
    paidPension: amount("paid_pension"),
  },
  (table) => [
    check("retirement_plans_ages", sql`${table.lastAge} >= ${table.retirementAge}`),
    check(
      "retirement_plans_amounts",
      sql`least(${table.spending}, ${table.saving}, ${table.otherIncome}, ${table.ahv}, ${table.germanPension}, ${table.paidPension}, ${table.healthPremium}) >= 0`,
    ),
  ],
);

/** Where somebody lives for taxes from a day on, until the next row, as they typed it in. */
export const taxResidencies = pgTable(
  "tax_residencies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    firstDay: date("first_day").notNull(),
    country: text("country").$type<PropertyCountry>().notNull(),
    /** Two letters, only in Switzerland. */
    canton: text("canton").$type<Canton>(),
    /** Whether they have a home in another country too. */
    hasOtherHome: boolean("has_other_home").notNull(),
  },
  (table) => [
    unique().on(table.userId, table.firstDay),
    check("tax_residencies_canton", sql`(${table.country} = 'CH') = (${table.canton} IS NOT NULL)`),
  ],
);

const percent = (name: string) => numeric(name, { precision: 4, scale: 2 }).notNull();

/** What every forecast assumes, in percent, and a year except for the tax. One row at most: without one, `USUAL_ASSUMPTIONS`. */
export const forecastAssumptions = pgTable(
  "forecast_assumptions",
  {
    id: boolean("id").primaryKey().default(true),
    inflation: percent("inflation"),
    cash: percent("cash"),
    bonds: percent("bonds"),
    shares: percent("shares"),
    other: percent("other"),
    /** How much health insurance premiums rise. */
    health: percent("health").default("3.80"),
    /** Taken once of retirement money paid as a capital. */
    payoutTax: percent("payout_tax").default("8.00"),
  },
  (table) => [check("forecast_assumptions_one_row", sql`${table.id}`)],
);

/** What became of a file in a dry run: all that is needed to import it again for the report. */
export type DryRunOutcome =
  | {
      kind: "statement";
      /** Without payments, positions and the figures to look for, which were compared with the document already. */
      statement: PreparedStatement;
      /** How many payments or positions there were. */
      count: number;
      fingerprint: string;
      doubts: FlagKind[];
      /** Those of the document's other accounts. */
      more?: (Part & { count: number })[];
    }
  | { kind: "trades"; trades: PreparedTrades; count: number; fingerprint: string; doubts: FlagKind[] }
  | { kind: "other"; document: OtherDocument; account: string | null }
  | { kind: "aside"; reason: PendingReason; title: string | null; fingerprint: string | null };

/** Every file of a dry run. Deleted with it, or after some days. */
export const dryRunFiles = pgTable(
  "dry_run_files",
  {
    dryRunId: uuid("dry_run_id")
      .notNull()
      .references(() => dryRuns.id, { onDelete: "cascade" }),
    onedriveId: text("onedrive_id").notNull(),
    name: text("name").notNull(),
    /** Why Claude was told to read it again, the last time. */
    problems: jsonb("problems").$type<string[]>().notNull().default([]),
    /** Null until Claude has handed it in. */
    outcome: jsonb("outcome").$type<DryRunOutcome>(),
    handedInAt: time("handed_in_at"),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.dryRunId, table.onedriveId] })],
);

/** Passwords of protected PDFs, encrypted (`src/server/import/pdf-passwords.ts`). Nobody can read one in Pica. */
export const pdfPasswords = pgTable("pdf_passwords", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** What it is for, as somebody typed it, such as a bank. */
  label: text("label").notNull(),
  secret: text("secret").notNull(),
  createdAt: createdAt(),
});

/** Readings until their document arrives, for a few minutes. */
export const uploads = pgTable("uploads", {
  ticketHash: text("ticket_hash").primaryKey(),
  /** The dry run it belongs to; null for a real import. */
  dryRunId: uuid("dry_run_id").references(() => dryRuns.id, { onDelete: "cascade" }),
  /** One per account in the document, or its trades. None if it is only to be opened, as it is protected. "several": a ticket for several documents, which bring theirs. */
  statement: jsonb("statement").$type<(PreparedStatement | PreparedTrades)[] | "several">().notNull(),
  expiresAt: time("expires_at").notNull(),
});

/** Open invitations; a used one is deleted. */
export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAt(),
  /** Unused, see the end of this file. */
  groupId: uuid("group_id").references(() => groups.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at").notNull(),
});

/** What somebody signed in must confirm with a passkey again: all change who gets into Pica for good. */
export const CONFIRMED_STEPS = ["add_passkey", "remove_passkey", "recovery_code", "invite"] as const;
export type ConfirmedStep = (typeof CONFIRMED_STEPS)[number];

/** What a passkey is being created or used for, until the browser answers. */
export type Purpose =
  | { kind: "login" }
  | { kind: "confirm"; userId: string; step: ConfirmedStep }
  | { kind: "add"; userId: string }
  | { kind: "setup"; userId: string; name: string }
  | { kind: "join"; userId: string; name: string; tokenHash: string }
  | { kind: "recover"; userId: string; codeHash: string };

/** One-time challenges for passkeys, for a few minutes. */
export const ceremonies = pgTable("ceremonies", {
  idHash: text("id_hash").primaryKey(),
  challenge: text("challenge").notNull(),
  purpose: jsonb("purpose").$type<Purpose>().notNull(),
  expiresAt: time("expires_at").notNull(),
});

/** Requests per client in the current minute. The client is a keyed hash of the IP address. */
export const rateLimits = pgTable("rate_limits", {
  client: text("client").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: time("expires_at").notNull(),
});

// Unused since 0.4.0, like `accounts.userId`, `accounts.visibility` and `invitations.groupId`. Dropped once that version is live, as the
// one before still writes to them (skill `add-migration`).

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: createdAt(),
});

const groupId = () =>
  uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" });

export const memberships = pgTable(
  "memberships",
  {
    userId: userId(),
    groupId: groupId(),
    role: text("role").notNull().default("member"),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.groupId] }), index().on(table.groupId)],
);

export const people = pgTable(
  "people",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    addedBy: text("added_by").references(() => users.id, { onDelete: "cascade" }),
    name: text("name"),
    createdAt: createdAt(),
  },
  (table) => [
    index().on(table.addedBy),
    check(
      "people_user_or_added",
      sql`(${table.userId} IS NULL) = (${table.addedBy} IS NOT NULL) AND (${table.userId} IS NULL) = (${table.name} IS NOT NULL)`,
    ),
  ],
);

export const accountHolders = pgTable(
  "account_holders",
  {
    accountId: accountId(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.personId] }), index().on(table.personId)],
);

export const changes = pgTable(
  "changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: accountId(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    before: jsonb("before").notNull(),
    after: jsonb("after").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.accountId), index().on(table.userId)],
);
