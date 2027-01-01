import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { OpenExpenses, RepaidExpenses, Repayments, Sums } from "@/app/components/CompanyExpenses";
import { Explained } from "@/app/components/Explained";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { expensesByMonth, partsOf } from "@/lib/company-expenses";
import { byHolder } from "@/lib/family";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { markedPayments, salariesFor } from "@/server/company-expenses";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).companyExpenses.title };
}

export default async function CompanyExpensesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.companyExpenses;
  const salaries = await salariesFor(user.id);
  const people = byHolder(await markedPayments(user.id), user.id).map(({ holder, accounts: payments }) => ({
    holder,
    ...expensesByMonth(payments),
  }));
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
      {people.length === 0 && (
        <div className="space-y-3 text-rock-700">
          <p>{texts.empty}</p>
          <p>{texts.how}</p>
        </div>
      )}
      <div className="space-y-10">
        {people.map(({ holder, months, repayments, open }) => (
          <section key={holder?.id ?? "open"} className="space-y-3">
            <h2 className={heading}>{holder?.name ?? messages.accounts.holderOpenTitle}</h2>
            <dl className="flex items-baseline justify-between gap-3 text-sm text-rock-800">
              <dt>
                <Explained title={texts.allOpen} closeLabel={messages.common.close}>
                  <p>{texts.how}</p>
                  <p>{texts.salaryHint}</p>
                  <p>{texts.lateHint}</p>
                  <p>{texts.repaidHint}</p>
                </Explained>
              </dt>
              <dd className="text-right font-medium text-rock-900">
                {open.length === 0 ? texts.nothing : <Sums sums={open} messages={messages} />}
              </dd>
            </dl>
            <OpenExpenses
              months={partsOf(months, true)}
              salaries={salaries.filter(({ holderId }) => holderId === (holder?.id ?? null))}
              messages={messages}
            />
            {partsOf(months, false).map((month) => (
              <RepaidExpenses key={month.month} month={month} messages={messages} />
            ))}
            {repayments.length > 0 && <Repayments repayments={repayments} messages={messages} />}
          </section>
        ))}
      </div>
    </AppPage>
  );
}
