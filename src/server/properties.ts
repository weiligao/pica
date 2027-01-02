/** Properties: what they are worth, whose they are, and who owes their mortgages. Everybody sees and changes them. */
import "server-only";
import { and, asc, desc, eq, inArray, ne, notExists, sql } from "drizzle-orm";
import { byName } from "@/lib/properties";
import type { ChosenOwner, Owner, PropertyDetails, ValueSource, YearFigures } from "@/lib/properties";
import { asUser, type Db } from "@/server/db/client";
import {
  accounts,
  borrowerPeople,
  borrowers,
  coOwners,
  mortgageProperties,
  properties,
  propertyShares,
  propertyValues,
  propertyYears,
  statements,
  users,
} from "@/server/db/schema";
import { forgetWithoutProperty } from "@/server/tenancies";

interface Person {
  userId: string | null;
  userName: string | null;
  coOwnerId: string | null;
  coOwnerName: string | null;
  isFamily: boolean | null;
}

/** Somebody who signs in, or a co-owner, whichever is there. */
const person = {
  userId: users.id,
  userName: users.name,
  coOwnerId: coOwners.id,
  coOwnerName: coOwners.name,
  isFamily: coOwners.isFamily,
};
const ownerOf = ({ userId, userName, coOwnerId, coOwnerName, isFamily }: Person): Owner =>
  userId === null
    ? { id: coOwnerId, name: coOwnerName, isFamily: isFamily ?? true }
    : { id: userId, name: userName, isFamily: true };

/** Every property with all its values and shares, in the order they were added. */
export async function allProperties(db: Db) {
  const all = await db.select().from(properties).orderBy(asc(properties.createdAt), asc(properties.id));
  const values = await db.select().from(propertyValues).orderBy(desc(propertyValues.day));
  const shares = await db
    .select({
      propertyId: propertyShares.propertyId,
      firstDay: propertyShares.firstDay,
      numerator: propertyShares.numerator,
      denominator: propertyShares.denominator,
      ...person,
    })
    .from(propertyShares)
    .leftJoin(users, eq(users.id, propertyShares.userId))
    .leftJoin(coOwners, eq(coOwners.id, propertyShares.coOwnerId))
    // The largest first, then by name. The ID only so that who gets a cent left over stays the same.
    .orderBy(
      desc(propertyShares.firstDay),
      desc(sql`${propertyShares.numerator}::numeric / ${propertyShares.denominator}`),
      asc(sql`coalesce(${users.name}, ${coOwners.name})`),
      asc(propertyShares.id),
    );
  return all.map((property) => ({
    ...property,
    /** Newest first. */
    values: values.filter(({ propertyId }) => propertyId === property.id),
    /** Who owned it from which day, newest first. */
    shares: [
      ...Map.groupBy(
        shares.filter(({ propertyId }) => propertyId === property.id),
        ({ firstDay }) => firstDay,
      ),
    ].map(([firstDay, ofDay]) => ({
      firstDay,
      shares: ofDay.map(({ numerator, denominator, ...owner }) => ({ numerator, denominator, owner: ownerOf(owner) })),
    })),
  }));
}

/** Who owes each loan by its latest statement, as printed, and who that is, or null while nobody has said. */
export async function borrowersByAccount(db: Db) {
  const latest = db
    .selectDistinctOn([statements.accountId], { id: statements.id, accountId: statements.accountId })
    .from(statements)
    .orderBy(statements.accountId, desc(statements.lastDay), desc(statements.firstDay))
    .as("latest");
  const rows = await db
    .select({
      accountId: latest.accountId,
      name: borrowers.name,
      numerator: borrowers.numerator,
      denominator: borrowers.denominator,
      ...person,
    })
    .from(borrowers)
    .innerJoin(latest, eq(latest.id, borrowers.statementId))
    .leftJoin(
      borrowerPeople,
      and(eq(borrowerPeople.accountId, latest.accountId), eq(borrowerPeople.name, borrowers.name)),
    )
    .leftJoin(users, eq(users.id, borrowerPeople.userId))
    .leftJoin(coOwners, eq(coOwners.id, borrowerPeople.coOwnerId))
    .orderBy(asc(borrowers.position));
  return Map.groupBy(
    rows.map(({ accountId, name, numerator, denominator, ...chosen }) => {
      const owner = ownerOf(chosen);
      return { accountId, name, numerator, denominator, person: owner.id === null ? null : owner };
    }),
    ({ accountId }) => accountId,
  );
}

/** Everybody who was named as an owner or borrower without having access to Pica. */
export const knownCoOwners = (userId: string) =>
  asUser(userId, (db) => db.select().from(coOwners).orderBy(asc(coOwners.name), asc(coOwners.id)));

/** The columns for a chosen owner. Somebody new is added. Null if they don't exist. */
async function storedOwner(db: Db, owner: ChosenOwner): Promise<{ userId?: string; coOwnerId?: string } | null> {
  if (owner === null) {
    return {};
  }
  if ("user" in owner) {
    return (await db.$count(users, eq(users.id, owner.user))) ? { userId: owner.user } : null;
  }
  if ("coOwner" in owner) {
    return (await db.$count(coOwners, eq(coOwners.id, owner.coOwner))) ? { coOwnerId: owner.coOwner } : null;
  }
  const [added] = await db.insert(coOwners).values(owner).returning({ id: coOwners.id });
  return added ? { coOwnerId: added.id } : null;
}

/** Their name isn't kept longer than it is needed. */
const forgetUnused = (db: Db) =>
  db
    .delete(coOwners)
    .where(
      and(
        notExists(db.select().from(propertyShares).where(eq(propertyShares.coOwnerId, coOwners.id))),
        notExists(db.select().from(borrowerPeople).where(eq(borrowerPeople.coOwnerId, coOwners.id))),
      ),
    );

export interface ChosenShare {
  owner: ChosenOwner;
  numerator: number;
  denominator: number;
}

/** Undoes all of a transaction whose input names somebody who doesn't exist. */
class UnknownOwner extends Error {}
const orUnknownOwner = <T>(step: Promise<T>): Promise<T | "unknown_owner"> =>
  step.catch((error: unknown) => {
    if (error instanceof UnknownOwner) {
      return "unknown_owner" as const;
    }
    throw error;
  });

async function insertShares(db: Db, propertyId: string, firstDay: string, shares: ChosenShare[]) {
  for (const { owner, numerator, denominator } of shares) {
    const stored = await storedOwner(db, owner);
    if (!stored) {
      throw new UnknownOwner();
    }
    await db.insert(propertyShares).values({ propertyId, firstDay, numerator, denominator, ...stored });
  }
}

/** Returns its ID. */
export const addProperty = (
  userId: string,
  {
    firstDay,
    shares,
    ...details
  }: PropertyDetails & {
    currency: string;
    firstDay: string;
    shares: ChosenShare[];
  },
) =>
  orUnknownOwner(
    asUser(userId, async (db) => {
      const id = crypto.randomUUID();
      await db.insert(properties).values({ id, ...details });
      await insertShares(db, id, firstDay, shares);
      return { id };
    }),
  );

/** False if there is no such property, as everywhere here. */
export const changeProperty = (userId: string, id: string, details: PropertyDetails) =>
  asUser(userId, async (db) => {
    const changed = await db.update(properties).set(details).where(eq(properties.id, id)).returning({
      id: properties.id,
    });
    return changed.length > 0;
  });

/** With its values, shares and tenancies, unless one has another property too. Its mortgages stay, and count only if they are for another one too. */
export const removeProperty = (userId: string, id: string) =>
  asUser(userId, async (db) => {
    const removed = await db.delete(properties).where(eq(properties.id, id)).returning({ id: properties.id });
    await forgetUnused(db);
    await forgetWithoutProperty(db);
    return removed.length > 0;
  });

/** Locks it, so that two requests for the same one come after each other. */
const isProperty = async (db: Db, id: string) =>
  (await db.select({ id: properties.id }).from(properties).where(eq(properties.id, id)).for("update")).length > 0;

/** Who owns it from a day on. Replaces what was there for the same day. */
export const setShares = (userId: string, propertyId: string, firstDay: string, shares: ChosenShare[]) =>
  orUnknownOwner(
    asUser(userId, async (db) => {
      if (!(await isProperty(db, propertyId))) {
        return false;
      }
      await db
        .delete(propertyShares)
        .where(and(eq(propertyShares.propertyId, propertyId), eq(propertyShares.firstDay, firstDay)));
      await insertShares(db, propertyId, firstDay, shares);
      await forgetUnused(db);
      return true;
    }),
  );

/** The last ones stay, as a property always belongs to somebody. */
export const removeShares = (userId: string, propertyId: string, firstDay: string) =>
  asUser(userId, async (db) => {
    if (!(await isProperty(db, propertyId))) {
      return false;
    }
    const ofProperty = eq(propertyShares.propertyId, propertyId);
    if (!(await db.$count(propertyShares, and(ofProperty, ne(propertyShares.firstDay, firstDay))))) {
      return false;
    }
    const removed = await db
      .delete(propertyShares)
      .where(and(ofProperty, eq(propertyShares.firstDay, firstDay)))
      .returning({ id: propertyShares.id });
    await forgetUnused(db);
    return removed.length > 0;
  });

/** Replaces the value of the same day. */
export const setValue = (
  userId: string,
  propertyId: string,
  value: { day: string; value: string; source: ValueSource },
) =>
  asUser(userId, async (db) => {
    if (!(await isProperty(db, propertyId))) {
      return false;
    }
    await db
      .delete(propertyValues)
      .where(and(eq(propertyValues.propertyId, propertyId), eq(propertyValues.day, value.day)));
    await db.insert(propertyValues).values({ propertyId, ...value });
    return true;
  });

export const removeValue = (userId: string, propertyId: string, day: string) =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(propertyValues)
      .where(and(eq(propertyValues.propertyId, propertyId), eq(propertyValues.day, day)))
      .returning({ id: propertyValues.id });
    return removed.length > 0;
  });

/** By name. */
export const propertyNames = (userId: string) =>
  asUser(userId, async (db) =>
    (await db.select({ id: properties.id, name: properties.name }).from(properties).orderBy(asc(properties.id))).sort(
      byName,
    ),
  );

/** Newest first. */
export const yearsOf = (userId: string, propertyId: string) =>
  asUser(userId, (db) =>
    db
      .select({
        year: propertyYears.year,
        additionalCosts: propertyYears.additionalCosts,
        fundPaid: propertyYears.fundPaid,
        fundBalance: propertyYears.fundBalance,
        taxValue: propertyYears.taxValue,
        rentalValue: propertyYears.rentalValue,
      })
      .from(propertyYears)
      .where(eq(propertyYears.propertyId, propertyId))
      .orderBy(desc(propertyYears.year)),
  );

/** Replaces what was there for the same year. */
export const setYear = (userId: string, propertyId: string, figures: YearFigures) =>
  asUser(userId, async (db) => {
    if (!(await isProperty(db, propertyId))) {
      return false;
    }
    await db
      .delete(propertyYears)
      .where(and(eq(propertyYears.propertyId, propertyId), eq(propertyYears.year, figures.year)));
    await db.insert(propertyYears).values({ propertyId, ...figures });
    return true;
  });

export const removeYear = (userId: string, propertyId: string, year: number) =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(propertyYears)
      .where(and(eq(propertyYears.propertyId, propertyId), eq(propertyYears.year, year)))
      .returning({ year: propertyYears.year });
    return removed.length > 0;
  });

/** Who these names printed for a loan are. Names from its other documents stay as chosen. */
export const setBorrowers = (
  userId: string,
  accountId: string,
  people: { name: string; owner: NonNullable<ChosenOwner> }[],
) =>
  orUnknownOwner(
    asUser(userId, async (db) => {
      if (!(await db.$count(accounts, eq(accounts.id, accountId)))) {
        return false;
      }
      await db.delete(borrowerPeople).where(
        and(
          eq(borrowerPeople.accountId, accountId),
          inArray(
            borrowerPeople.name,
            people.map(({ name }) => name),
          ),
        ),
      );
      for (const { name, owner } of people) {
        const stored = await storedOwner(db, owner);
        if (!stored) {
          throw new UnknownOwner();
        }
        await db.insert(borrowerPeople).values({ accountId, name, ...stored });
      }
      await forgetUnused(db);
      return true;
    }),
  );

/** All its properties need the same currency, as the debt is divided by what they are worth. */
export const assignMortgage = (
  userId: string,
  propertyId: string,
  accountId: string,
): Promise<"saved" | "not_found" | "not_a_mortgage" | "other_currency"> =>
  asUser(userId, async (db) => {
    const [property] = await db
      .select({ currency: properties.currency })
      .from(properties)
      .where(eq(properties.id, propertyId));
    if (!property) {
      return "not_found";
    }
    if (!(await db.$count(accounts, and(eq(accounts.id, accountId), eq(accounts.type, "mortgage"))))) {
      return "not_a_mortgage";
    }
    const others = await db
      .select({ currency: properties.currency })
      .from(mortgageProperties)
      .innerJoin(properties, eq(properties.id, mortgageProperties.propertyId))
      .where(eq(mortgageProperties.accountId, accountId));
    if (others.some(({ currency }) => currency !== property.currency)) {
      return "other_currency";
    }
    await db.insert(mortgageProperties).values({ accountId, propertyId }).onConflictDoNothing();
    return "saved";
  });

export const unassignMortgage = (userId: string, propertyId: string, accountId: string) =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(mortgageProperties)
      .where(and(eq(mortgageProperties.propertyId, propertyId), eq(mortgageProperties.accountId, accountId)))
      .returning({ accountId: mortgageProperties.accountId });
    return removed.length > 0;
  });
