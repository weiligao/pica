import { BackLink } from "@/app/components/BackLink";
import { BalanceAlerts } from "@/app/components/BalanceAlerts";
import { Explained } from "@/app/components/Explained";
import { heading } from "@/app/components/styles";
import { SuspicionRules } from "@/app/components/SuspicionRules";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { shortNames } from "@/lib/account-text";
import { isLoan } from "@/lib/accounts";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { balanceAlertsFor } from "@/server/balance-alerts";
import { suspicionLimitsFor } from "@/server/suspicious";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).suspicionRules.title };
}

export default async function SuspicionRulesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.suspicionRules;
  const accounts = (await accountsFor(user.id)).filter(({ type }) => !isLoan(type));
  const names = shortNames(accounts, messages);
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={texts.title}
      note={texts.intro}
      current="settings"
      above={
        <BackLink href={localePath(locale, "/settings")} className="mb-4 min-h-6">
          {messages.settings.title}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>{messages.check.suspiciousTitle}</h2>
          <SuspicionRules limits={await suspicionLimitsFor(user.id)} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>
            <Explained title={messages.balanceAlerts.title} closeLabel={messages.common.close}>
              <p>{messages.balanceAlerts.hint}</p>
            </Explained>
          </h2>
          <BalanceAlerts
            alerts={await balanceAlertsFor(user.id)}
            accounts={accounts.map(({ id, currency }, i) => ({ id, currency, name: names[i] ?? "" }))}
            messages={messages}
          />
        </section>
      </div>
    </SignedInPage>
  );
}
