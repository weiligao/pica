import { FamilyBalances } from "@/app/components/FamilyBalances";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { byHolder } from "@/lib/family";
import { inCurrency } from "@/lib/flows";
import { getMessages } from "@/lib/i18n";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { ratesForPayments, totalsCurrencyOf } from "@/server/currencies";
import { paidForOthers } from "@/server/paid-for-others";
import { transfersBetweenPeople } from "@/server/transfers";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).familyBalances.title };
}

export default async function FamilyBalancesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.familyBalances;
  const { flows: transfers, period, ...unclear } = await transfersBetweenPeople(user.id);
  const { flows: shares, ...open } = await paidForOthers(user.id);
  const all = [...transfers, ...shares];
  const currency = await totalsCurrencyOf(user.id);
  const flows = inCurrency(all, currency, await ratesForPayments(all, currency));
  // Also those nobody transferred anything.
  const holders = byHolder(await accountsFor(user.id), user.id).flatMap(({ holder }) => holder ?? []);
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} current="familyBalances">
      <div className="space-y-8">
        <FamilyBalances
          holders={holders}
          flows={flows}
          notCounted={{ transfers: unclear, shares: open }}
          period={period}
          viewer={user.id}
          currency={currency}
          messages={messages}
        />
      </div>
    </SignedInPage>
  );
}
