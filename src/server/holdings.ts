/** What a security invests in. Everybody in the family corrects it; Postgres checks that again (`asUser`). */
import "server-only";
import { eq, sql } from "drizzle-orm";
import type { HoldingClass } from "@/lib/holdings";
import { asUser } from "@/server/db/client";
import { holdingClasses, holdings } from "@/server/db/schema";

/** What counts, with `holdingClasses` joined by ISIN: what somebody chose, then Claude's suggestion. */
export const classOfHolding = sql<HoldingClass>`coalesce(${holdingClasses.class}, ${holdings.class})`;

/** Sets the class of a position's security, wherever it is held. Returns whether there is such a position with an ISIN. */
export const setClass = (userId: string, holdingId: string, chosen: HoldingClass): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [holding] = await db.select({ isin: holdings.isin }).from(holdings).where(eq(holdings.id, holdingId));
    if (!holding?.isin) {
      return false;
    }
    await db
      .insert(holdingClasses)
      .values({ isin: holding.isin, class: chosen })
      .onConflictDoUpdate({ target: holdingClasses.isin, set: { class: chosen } });
    return true;
  });
