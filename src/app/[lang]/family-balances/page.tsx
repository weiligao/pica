import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { FamilyBalances } from "@/app/components/FamilyBalances";
import { hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { byHolder } from "@/lib/family";
import { inCurrency } from "@/lib/flows";
import { fill, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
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
  const { flows: transfers, withoutHolder, withoutOtherSide } = await transfersBetweenPeople(user.id);
  const { flows: shares, ...open } = await paidForOthers(user.id);
  const all = [...transfers, ...shares];
  const currency = await totalsCurrencyOf(user.id);
  const flows = inCurrency(all, currency, await ratesForPayments(all, currency));
  // Also those nobody transferred anything.
  const holders = byHolder(await accountsFor(user.id), user.id).flatMap(({ holder }) => holder ?? []);
  const reasons = (counts: Partial<Record<keyof typeof texts.missing, number>>) =>
    Object.entries(counts).flatMap(([reason, count]) => {
      const { one, many } = texts.missing[reason as keyof typeof texts.missing];
      return count === 0 ? [] : [count === 1 ? one : fill(many, { count: String(count) })];
    });
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      current="home"
      above={
        <BackLink href={localePath(locale, "/")} className="mb-4 min-h-6">
          {messages.nav.home}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <p className={hint}>{texts.intro}</p>
        <FamilyBalances
          holders={holders}
          flows={flows}
          notCounted={{ transfers: reasons({ withoutHolder, withoutOtherSide }), shares: reasons(open) }}
          viewer={user.id}
          currency={currency}
          messages={messages}
        />
      </div>
    </AppPage>
  );
}
