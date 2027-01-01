import { fileLabel } from "@/lib/import/filing";
import type { Db } from "@/server/db/client";
import { recoveryCodeHash } from "@/server/auth/secrets";
import { accounts, banks, users } from "@/server/db/schema";
import { SAMPLE_CODES } from "./sample-code";

/** A made-up family: Anna owns this Pica, Beat looks and answers, and nobody signs in as Cora. One account's holder is still open. */
export async function addSampleFamily(db: Db) {
  const [musterbank, beispielbank] = await db
    .insert(banks)
    .values([{ name: "Musterbank", website: "https://musterbank.example/login" }, { name: "Beispielbank" }])
    .returning();
  if (!musterbank || !beispielbank) {
    throw new Error("Nothing was inserted");
  }
  await db.insert(users).values([
    { id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: recoveryCodeHash(SAMPLE_CODES.anna) },
    { id: "beat", name: "Beat", recoveryCodeHash: recoveryCodeHash(SAMPLE_CODES.beat) },
    { id: "cora", name: "Cora", recoveryCodeHash: recoveryCodeHash(crypto.randomUUID()) },
  ]);
  const account = async (values: Omit<typeof accounts.$inferInsert, "currency" | "fileLabel">) => {
    const [added] = await db
      .insert(accounts)
      .values({ currency: "CHF", fileLabel: fileLabel(values.type, values.lastDigits, "CHF"), ...values })
      .returning();
    return added?.id ?? "";
  };
  return {
    everyday: await account({
      holderId: "anna",
      bankId: musterbank.id,
      type: "everyday",
      lastDigits: "1234",
    }),
    open: await account({ bankId: musterbank.id, type: "savings", lastDigits: "5678", name: "Ferien" }),
    beatSavings: await account({
      holderId: "beat",
      bankId: beispielbank.id,
      type: "savings",
      lastDigits: "2468",
    }),
    beatPension: await account({
      holderId: "beat",
      bankId: beispielbank.id,
      type: "pension",
      lastDigits: "1357",
    }),
  };
}
