import type { Db } from "@/server/db/client";
import { hashOf, recoveryCodeHash } from "@/server/auth/secrets";
import { accountHolders, accounts, banks, groups, memberships, people, users } from "@/server/db/schema";

/** Signs in as the first of the family, on /recover. Works once, as every recovery code. */
export const SAMPLE_RECOVERY_CODE = "MADE-HPFA-M2YA-NNA2-3456";

/** A made-up family: Anna and Beat sign in, Clara doesn't. Between them they have every kind of access to an account. */
export async function addSampleFamily(db: Db) {
  const [group] = await db.insert(groups).values({}).returning();
  const [musterbank, beispielbank] = await db
    .insert(banks)
    .values([{ name: "Musterbank" }, { name: "Beispielbank" }])
    .returning();
  if (!group || !musterbank || !beispielbank) {
    throw new Error("Nothing was inserted");
  }
  await db.insert(users).values([
    { id: "anna", name: "Anna", recoveryCodeHash: recoveryCodeHash(SAMPLE_RECOVERY_CODE) },
    { id: "beat", name: "Beat", recoveryCodeHash: hashOf("nobody has this one") },
  ]);
  await db.insert(memberships).values(["anna", "beat"].map((userId) => ({ userId, groupId: group.id })));

  const person = async (values: typeof people.$inferInsert) => {
    const [added] = await db.insert(people).values(values).returning();
    return added?.id ?? "";
  };
  const anna = await person({ userId: "anna" });
  const beat = await person({ userId: "beat" });
  const clara = await person({ addedBy: "anna", name: "Clara" });

  const account = async (values: Omit<typeof accounts.$inferInsert, "currency">, holders: string[]) => {
    const [added] = await db
      .insert(accounts)
      .values({ currency: "CHF", ...values })
      .returning();
    const accountId = added?.id ?? "";
    await db.insert(accountHolders).values(holders.map((personId) => ({ accountId, personId })));
    return accountId;
  };
  return {
    people: { anna, beat, clara },
    accounts: {
      joint: await account(
        { userId: "anna", bankId: musterbank.id, type: "everyday", lastDigits: "1234", visibility: "shared" },
        [anna, beat],
      ),
      annaPrivate: await account(
        {
          userId: "anna",
          bankId: musterbank.id,
          type: "savings",
          lastDigits: "5678",
          visibility: "private",
          name: "Überraschung",
        },
        [anna],
      ),
      claraShared: await account(
        { userId: "anna", bankId: beispielbank.id, type: "savings", lastDigits: "2468", visibility: "shared" },
        [clara],
      ),
      beatShared: await account(
        { userId: "beat", bankId: beispielbank.id, type: "pension", lastDigits: "1357", visibility: "shared" },
        [beat],
      ),
    },
  };
}
