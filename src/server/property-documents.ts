/** Which filed documents are about which property. Everybody in the family sees and chooses them (`asUser`). */
import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { OtherKind } from "@/lib/import/document";
import { asUser } from "@/server/db/client";
import { documents, properties, propertyDocuments } from "@/server/db/schema";

/** What can be about a property. Statements and what is about an account are found there. */
const KINDS: OtherKind[] = [
  "property",
  "rental_contract",
  "contract",
  "insurance_policy",
  "invoice",
  "reimbursement",
  "letter",
  "tax_certificate",
  "tax_assessment",
];
const canBeAssigned = and(eq(documents.status, "filed"), inArray(documents.kind, KINDS));
const shown = { id: documents.id, name: documents.name, status: documents.status, kind: documents.kind };

/** Those of a property, and all others that could be, also if they are about another one. Newest first. */
export const documentsOf = (userId: string, propertyId: string) =>
  asUser(userId, async (db) => {
    const all = await db
      .select({ ...shown, assigned: propertyDocuments.propertyId })
      .from(documents)
      .leftJoin(
        propertyDocuments,
        and(eq(propertyDocuments.documentId, documents.id), eq(propertyDocuments.propertyId, propertyId)),
      )
      .where(canBeAssigned)
      // A file's name starts with its day.
      .orderBy(desc(documents.name), desc(documents.id));
    const some = (isAssigned: boolean) =>
      all.flatMap(({ assigned, ...document }) => ((assigned !== null) === isAssigned ? [document] : []));
    return { assigned: some(true), assignable: some(false) };
  });

/** False if there is no such property, or the document can't be about one. */
export const assignDocument = (userId: string, propertyId: string, documentId: string) =>
  asUser(userId, async (db) => {
    const isProperty = (await db.$count(properties, eq(properties.id, propertyId))) > 0;
    const isDocument = (await db.$count(documents, and(eq(documents.id, documentId), canBeAssigned))) > 0;
    if (!isProperty || !isDocument) {
      return false;
    }
    await db.insert(propertyDocuments).values({ propertyId, documentId }).onConflictDoNothing();
    return true;
  });

export const unassignDocument = (userId: string, propertyId: string, documentId: string) =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(propertyDocuments)
      .where(and(eq(propertyDocuments.propertyId, propertyId), eq(propertyDocuments.documentId, documentId)))
      .returning({ id: propertyDocuments.documentId });
    return removed.length > 0;
  });
