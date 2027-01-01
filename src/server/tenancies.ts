/** Who rents the properties, their rents and deposits. Everybody in the family sees and changes them (`asUser`). */
import "server-only";
import { and, asc, desc, eq, gt, inArray, isNotNull, lt, lte, ne, notExists, or } from "drizzle-orm";
import { swissToday } from "@/lib/properties";
import type { Deposit, Rent, Tenancy, TenancyDetails } from "@/lib/tenancies";
import { asUser, type Db } from "@/server/db/client";
import { deposits, properties, rents, tenancies } from "@/server/db/schema";

/** Every tenancy of a property, the newest first, also with its rents for other properties. */
export const tenanciesOf = (userId: string, propertyId: string): Promise<Tenancy[]> =>
  asUser(userId, async (db) => {
    const ofProperty = db.select({ id: rents.tenancyId }).from(rents).where(eq(rents.propertyId, propertyId));
    const found = await db
      .select()
      .from(tenancies)
      .where(inArray(tenancies.id, ofProperty))
      .orderBy(desc(tenancies.firstDay), asc(tenancies.id));
    const ids = found.map(({ id }) => id);
    const rentsFound = await db.select().from(rents).where(inArray(rents.tenancyId, ids)).orderBy(desc(rents.firstDay));
    const depositsFound = await db.select().from(deposits).where(inArray(deposits.tenancyId, ids));
    return found.map((tenancy) => {
      const deposit = depositsFound.find(({ tenancyId }) => tenancyId === tenancy.id);
      return {
        ...tenancy,
        rents: rentsFound
          .filter(({ tenancyId }) => tenancyId === tenancy.id)
          .map(({ propertyId: id, firstDay, net, additionalCosts, indexMonth }) => ({
            ...{ propertyId: id, firstDay, net, additionalCosts, indexMonth },
          })),
        deposit: deposit ? withoutId(deposit) : null,
      };
    });
  });
const withoutId = ({ agreed, bank, isTenants, paidOn, returnedOn, balance, balanceDay }: Deposit): Deposit => ({
  ...{ agreed, bank, isTenants, paidOn, returnedOn, balance, balanceDay },
});

/** Whether all exist and have the same currency, as a tenancy pays in one. */
async function fitTogether(db: Db, propertyIds: string[]) {
  const ids = [...new Set(propertyIds)];
  const found = await db.select({ currency: properties.currency }).from(properties).where(inArray(properties.id, ids));
  return found.length === ids.length && new Set(found.map(({ currency }) => currency)).size === 1;
}

/** Locks it, so that two requests for the same one come after each other. */
async function lockedTenancy(db: Db, id: string) {
  const [tenancy] = await db.select().from(tenancies).where(eq(tenancies.id, id)).for("update");
  return tenancy;
}

/** With its first rents. False if there is no such property, or they have several currencies. */
export const addTenancy = (userId: string, { rents: first, ...details }: TenancyDetails & { rents: Rent[] }) =>
  asUser(userId, async (db) => {
    if (
      !(await fitTogether(
        db,
        first.map(({ propertyId }) => propertyId),
      ))
    ) {
      return false;
    }
    const id = crypto.randomUUID();
    await db.insert(tenancies).values({ id, ...details });
    await db.insert(rents).values(first.map((rent) => ({ ...rent, tenancyId: id, firstDay: details.firstDay })));
    return true;
  });

/** Its first rents move with its first day. All later ones have to start after it, and by its last day. */
export const changeTenancy = (
  userId: string,
  id: string,
  details: TenancyDetails,
): Promise<"changed" | "not_found" | "later_rent"> =>
  asUser(userId, async (db) => {
    const tenancy = await lockedTenancy(db, id);
    if (!tenancy) {
      return "not_found";
    }
    const isOutside = and(
      eq(rents.tenancyId, id),
      ne(rents.firstDay, tenancy.firstDay),
      or(
        lte(rents.firstDay, details.firstDay),
        details.lastDay === null ? undefined : gt(rents.firstDay, details.lastDay),
      ),
    );
    if (await db.$count(rents, isOutside)) {
      return "later_rent";
    }
    await db
      .update(rents)
      .set({ firstDay: details.firstDay })
      .where(and(eq(rents.tenancyId, id), eq(rents.firstDay, tenancy.firstDay)));
    await db.update(tenancies).set(details).where(eq(tenancies.id, id));
    return "changed";
  });

/** With its rents and deposit. */
export const removeTenancy = (userId: string, id: string) =>
  asUser(userId, async (db) => {
    const removed = await db.delete(tenancies).where(eq(tenancies.id, id)).returning({ id: tenancies.id });
    return removed.length > 0;
  });

/** A tenant's name isn't kept once none of their properties is there anymore. */
export const forgetWithoutProperty = (db: Db) =>
  db.delete(tenancies).where(notExists(db.select().from(rents).where(eq(rents.tenancyId, tenancies.id))));

/** What it pays from a day on, also for a property it adds then. Replaces what was there for the same day. */
export const setRents = (
  userId: string,
  id: string,
  firstDay: string,
  chosen: Rent[],
): Promise<"saved" | "not_found" | "outside"> =>
  asUser(userId, async (db) => {
    const tenancy = await lockedTenancy(db, id);
    const before = await db.select({ propertyId: rents.propertyId }).from(rents).where(eq(rents.tenancyId, id));
    const all = [...before, ...chosen].map(({ propertyId }) => propertyId);
    if (!tenancy || !(await fitTogether(db, all))) {
      return "not_found";
    }
    if (firstDay < tenancy.firstDay || (tenancy.lastDay !== null && firstDay > tenancy.lastDay)) {
      return "outside";
    }
    const ids = chosen.map(({ propertyId }) => propertyId);
    await db
      .delete(rents)
      .where(and(eq(rents.tenancyId, id), eq(rents.firstDay, firstDay), inArray(rents.propertyId, ids)));
    await db.insert(rents).values(chosen.map((rent) => ({ ...rent, tenancyId: id, firstDay })));
    return "saved";
  });

/** Not the first ones, as a tenancy always has a rent. */
export const removeRents = (userId: string, id: string, firstDay: string) =>
  asUser(userId, async (db) => {
    const tenancy = await lockedTenancy(db, id);
    if (!tenancy || tenancy.firstDay === firstDay) {
      return false;
    }
    const removed = await db
      .delete(rents)
      .where(and(eq(rents.tenancyId, id), eq(rents.firstDay, firstDay)))
      .returning({ id: rents.id });
    return removed.length > 0;
  });

/** Replaces the one before. */
export const setDeposit = (userId: string, id: string, deposit: Deposit) =>
  asUser(userId, async (db) => {
    if (!(await lockedTenancy(db, id))) {
      return false;
    }
    await db.delete(deposits).where(eq(deposits.tenancyId, id));
    await db.insert(deposits).values({ tenancyId: id, ...deposit });
    return true;
  });

export const removeDeposit = (userId: string, id: string) =>
  asUser(userId, async (db) => {
    const removed = await db.delete(deposits).where(eq(deposits.tenancyId, id)).returning({ id: deposits.tenancyId });
    return removed.length > 0;
  });

const hasContact = or(isNotNull(tenancies.phone), isNotNull(tenancies.email));

/** Tenancies that are over and still have a phone number or an e-mail, which somebody has to delete. Oldest first. */
export const contactsToDelete = (userId: string, today = swissToday()) =>
  asUser(userId, async (db) => {
    const over = await db
      .select({ id: tenancies.id, name: tenancies.name, lastDay: tenancies.lastDay })
      .from(tenancies)
      .where(and(lt(tenancies.lastDay, today), hasContact))
      .orderBy(asc(tenancies.lastDay), asc(tenancies.id));
    const rented = await db
      .selectDistinct({ tenancyId: rents.tenancyId, id: properties.id, name: properties.name })
      .from(rents)
      .innerJoin(properties, eq(properties.id, rents.propertyId))
      .where(
        inArray(
          rents.tenancyId,
          over.map(({ id }) => id),
        ),
      )
      .orderBy(asc(properties.name), asc(properties.id));
    return over.map(({ id, name, lastDay }) => ({
      id,
      name,
      lastDay: lastDay ?? today,
      properties: rented.filter(({ tenancyId }) => tenancyId === id).map((each) => ({ id: each.id, name: each.name })),
    }));
  });

/** Deletes phone and e-mail of one that is over. False if it isn't, or has none. */
export const deleteContact = (userId: string, id: string, today = swissToday()) =>
  asUser(userId, async (db) => {
    const deleted = await db
      .update(tenancies)
      .set({ phone: null, email: null })
      .where(and(eq(tenancies.id, id), lt(tenancies.lastDay, today), hasContact))
      .returning({ id: tenancies.id });
    return deleted.length > 0;
  });
