/** What a security invests in. Everybody in the family corrects it; Postgres checks that again (`asUser`). */
import "server-only";
import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { classOfCfi } from "@/lib/cfi";
import type { HoldingClass } from "@/lib/holdings";
import { addDays } from "@/lib/import/periods";
import { asUser } from "@/server/db/client";
import { holdingClasses, holdings, instruments } from "@/server/db/schema";
import { asOwner } from "@/server/import/store";

/** What counts, with both tables joined by ISIN: what somebody chose, then ESMA's register, then Claude's suggestion. */
export const classOfHolding = sql<HoldingClass>`coalesce(${holdingClasses.class}, ${instruments.class}, ${holdings.class})`;
/** Whether the register says that it is a fund traded on an exchange. */
export const isEtf = sql<boolean>`coalesce(${instruments.cfi} LIKE 'CE%', false)`;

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

const REGISTER = "https://registers.esma.europa.eu/solr/esma_registers_firds/select";
/** The rest follows on the next days. */
const ISINS_AT_ONCE = 100;
/** The register may get a security later, such as a new fund. */
const DAYS_UNTIL_ASKED_AGAIN = 30;
const registerAnswer = z.object({
  response: z.object({
    docs: z.array(z.object({ isin: z.string(), gnr_cfi_code: z.string().regex(/^[A-Z]{6}$/) })),
  }),
});

/**
 * Asks ESMA's register for the securities it wasn't asked for yet. Returns how many it knows. An error leaves everything
 * as it was; the next run asks again.
 */
export async function lookUpInstruments(now = new Date()): Promise<number> {
  const today = now.toISOString().slice(0, 10);
  const wanted = await asOwner(null, (db) =>
    db
      .selectDistinct({ isin: holdings.isin })
      .from(holdings)
      .leftJoin(instruments, eq(instruments.isin, holdings.isin))
      .where(
        and(
          isNotNull(holdings.isin),
          or(
            isNull(instruments.isin),
            and(isNull(instruments.cfi), lt(instruments.lookedUpOn, addDays(today, -DAYS_UNTIL_ASKED_AGAIN))),
          ),
        ),
      )
      .limit(ISINS_AT_ONCE),
  );
  const isins = wanted.flatMap(({ isin }) => isin ?? []);
  if (isins.length === 0) {
    return 0;
  }
  const response = await fetch(REGISTER, {
    // Not in the address, which could end up in a log.
    method: "POST",
    body: new URLSearchParams({
      q: `isin:(${isins.join(" OR ")})`,
      fq: "type_s:parent AND gnr_cfi_code:*",
      fl: "isin,gnr_cfi_code",
      // It has an entry for every exchange; one is enough.
      group: "true",
      "group.field": "isin",
      "group.main": "true",
      rows: String(isins.length),
      wt: "json",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    throw new Error(`ESMA's register answered ${response.status}`);
  }
  const answer = registerAnswer.safeParse(await response.json().catch(() => null));
  if (!answer.success) {
    throw new Error("Not the expected answer from ESMA's register");
  }
  const codes = new Map(answer.data.response.docs.map(({ isin, gnr_cfi_code: cfi }) => [isin, cfi]));
  const rows = isins.map((isin) => {
    const cfi = codes.get(isin) ?? null;
    return { isin, cfi, class: cfi === null ? null : classOfCfi(cfi), lookedUpOn: today };
  });
  await asOwner(null, (db) =>
    db
      .insert(instruments)
      .values(rows)
      .onConflictDoUpdate({
        target: instruments.isin,
        set: { cfi: sql`excluded.cfi`, class: sql`excluded.class`, lookedUpOn: sql`excluded.looked_up_on` },
      }),
  );
  return rows.filter(({ cfi }) => cfi !== null).length;
}
