/** Whom to reach about a property. Everybody in the family sees and changes them (`asUser`). */
import "server-only";
import { asc, eq } from "drizzle-orm";
import { MAX_CONTACTS, type Contact, type ContactDetails } from "@/lib/contacts";
import { asUser } from "@/server/db/client";
import { contacts, properties } from "@/server/db/schema";

export const contactsOf = (userId: string, propertyId: string): Promise<Contact[]> =>
  asUser(userId, (db) =>
    db
      .select({
        ...{ id: contacts.id, role: contacts.role, name: contacts.name, phone: contacts.phone, email: contacts.email },
      })
      .from(contacts)
      .where(eq(contacts.propertyId, propertyId))
      .orderBy(asc(contacts.role), asc(contacts.name), asc(contacts.id)),
  );

export const addContact = (
  userId: string,
  propertyId: string,
  details: ContactDetails,
): Promise<"added" | "not_found" | "too_many"> =>
  asUser(userId, async (db) => {
    const [property] = await db
      .select({ id: properties.id })
      .from(properties)
      .where(eq(properties.id, propertyId))
      .for("update");
    if (!property) {
      return "not_found";
    }
    if ((await db.$count(contacts, eq(contacts.propertyId, propertyId))) >= MAX_CONTACTS) {
      return "too_many";
    }
    await db.insert(contacts).values({ propertyId, ...details });
    return "added";
  });

export const changeContact = (userId: string, id: string, details: ContactDetails) =>
  asUser(userId, async (db) => {
    const changed = await db.update(contacts).set(details).where(eq(contacts.id, id)).returning({ id: contacts.id });
    return changed.length > 0;
  });

export const removeContact = (userId: string, id: string) =>
  asUser(userId, async (db) => {
    const removed = await db.delete(contacts).where(eq(contacts.id, id)).returning({ id: contacts.id });
    return removed.length > 0;
  });
