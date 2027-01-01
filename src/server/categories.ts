/** What payments were for. Everybody in the family corrects it; Postgres checks that again (`asUser`). */
import "server-only";
import { eq, sql } from "drizzle-orm";
import type { Category } from "@/lib/categories";
import { asUser } from "@/server/db/client";
import { payeeCategories, paymentCategories, payments } from "@/server/db/schema";

/** To join `payeeCategories`. Postgres lowers both sides, as JavaScript does it differently for some letters. */
export const isPayeeOfPayment = sql`${payeeCategories.payee} = lower(${payments.payee})`;

/** What counts, with both tables joined: the payment's own, then its payee's, then Claude's suggestion. Or null. */
export const categoryOfPayment = sql<Category | null>`coalesce(${paymentCategories.category}, ${payeeCategories.category}, ${payments.category})`;

/** Sets the category of a payment, or of every payment with its payee. Returns whether there is such a payment or payee. */
export const setCategory = (
  userId: string,
  paymentId: string,
  category: Category,
  isForPayee: boolean,
): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [payment] = await db
      .select({ payee: sql<string | null>`lower(${payments.payee})` })
      .from(payments)
      .where(eq(payments.id, paymentId));
    if (!payment || (isForPayee && payment.payee === null)) {
      return false;
    }
    if (isForPayee && payment.payee !== null) {
      await db
        .insert(payeeCategories)
        .values({ payee: payment.payee, category })
        .onConflictDoUpdate({ target: payeeCategories.payee, set: { category } });
      // Otherwise an earlier choice for this one alone would still count.
      await db.delete(paymentCategories).where(eq(paymentCategories.paymentId, paymentId));
    } else {
      await db
        .insert(paymentCategories)
        .values({ paymentId, category })
        .onConflictDoUpdate({ target: paymentCategories.paymentId, set: { category } });
    }
    return true;
  });
