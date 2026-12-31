import "server-only";
import { sql } from "drizzle-orm";
import { bigint, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * The database's tables. After a change: `npm run db:generate -- --name <what-it-does>` (skill `add-migration`).
 * Secrets such as session tokens are only stored as hashes, so that a copy of the database can't be used to sign in.
 */

const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => time("created_at").notNull().defaultNow();

/** People who share accounts with each other. */
export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: createdAt(),
});

export const users = pgTable("users", {
  /** Random; also the user handle in the passkey. */
  id: text("id").primaryKey(),
  /** What the others call this person. */
  name: text("name").notNull(),
  recoveryCodeHash: text("recovery_code_hash").notNull(),
  createdAt: createdAt(),
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const groupId = () =>
  uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" });

export const memberships = pgTable(
  "memberships",
  {
    userId: userId(),
    groupId: groupId(),
    /** Everyone may do everything for now, so nothing reads it yet. */
    role: text("role").notNull().default("member"),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.groupId] }), index().on(table.groupId)],
);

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

/** Open invitations; a used one is deleted. */
export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  groupId: groupId(),
  createdAt: createdAt(),
  expiresAt: time("expires_at").notNull(),
});

/** What a passkey is being created or used for, until the browser answers. */
export type Purpose =
  | { kind: "login" }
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
