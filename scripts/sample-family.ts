import type { Db } from "@/server/db/client";
import { hashOf, recoveryCodeHash } from "@/server/auth/secrets";
import { accounts, banks, users } from "@/server/db/schema";
import { SAMPLE_RECOVERY_CODE } from "./sample-code";

/** A made-up family: Anna imports, also for Beat, who imported one account himself. One account's holder is still open. */
export async function addSampleFamily(db: Db) {
  const [musterbank, beispielbank] = await db
    .insert(banks)
    .values([{ name: "Musterbank" }, { name: "Beispielbank" }])
    .returning();
  if (!musterbank || !beispielbank) {
    throw new Error("Nothing was inserted");
  }
  await db.insert(users).values([
    { id: "anna", name: "Anna", recoveryCodeHash: recoveryCodeHash(SAMPLE_RECOVERY_CODE) },
    { id: "beat", name: "Beat", recoveryCodeHash: hashOf("nobody has this one") },
  ]);
  const account = async (values: Omit<typeof accounts.$inferInsert, "currency">) => {
    const [added] = await db
      .insert(accounts)
      .values({ currency: "CHF", ...values })
      .returning();
    return added?.id ?? "";
  };
  return {
    everyday: await account({
      userId: "anna",
      holderId: "anna",
      bankId: musterbank.id,
      type: "everyday",
      lastDigits: "1234",
    }),
    open: await account({ userId: "anna", bankId: musterbank.id, type: "savings", lastDigits: "5678", name: "Ferien" }),
    beatSavings: await account({
      userId: "anna",
      holderId: "beat",
      bankId: beispielbank.id,
      type: "savings",
      lastDigits: "2468",
    }),
    beatPension: await account({
      userId: "beat",
      holderId: "beat",
      bankId: beispielbank.id,
      type: "pension",
      lastDigits: "1357",
    }),
  };
}
