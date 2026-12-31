import "server-only";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AccountType } from "@/lib/accounts";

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
    expiresAt: time("expires_at").notNull(),
  },
  (table) => [index().on(table.userId)],
);

export const banks = pgTable("banks", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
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
    /** Whose money it is, only for sorting and totals. Null while nobody has said, or after they are deleted. */
    holderId: text("holder_id").references(() => users.id, { onDelete: "set null" }),
    /** Chosen by a person; without one, the type's name is shown. */
    name: text("name"),
    createdAt: createdAt(),
    /** Unused, see the end of this file. */
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    visibility: text("visibility"),
  },
  (table) => [index().on(table.userId), index().on(table.holderId)],
);

/** Open invitations; a used one is deleted. */
export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAt(),
  /** Unused, see the end of this file. */
  groupId: uuid("group_id").references(() => groups.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at").notNull(),
});

/** What somebody signed in must confirm with a passkey again: either gives lasting access as this person. */
export type ConfirmedStep = "add_passkey" | "recovery_code";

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

const accountId = () =>
  uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" });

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
