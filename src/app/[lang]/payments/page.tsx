import { AppPage } from "@/app/components/AppPage";
import { PaymentSearch } from "@/app/components/PaymentSearch";
import { hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName } from "@/lib/account-text";
import { byHolder } from "@/lib/family";
import { getMessages } from "@/lib/i18n";
import { OPEN_HOLDER } from "@/lib/payments";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { findPayments, paymentYears } from "@/server/payments";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).payments.title };
}

export default async function PaymentsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const newest = await findPayments(user.id);
  const years = await paymentYears(user.id);
  const groups = byHolder(await accountsFor(user.id), user.id);
  return (
    <AppPage messages={messages} title={messages.payments.title} current="payments">
      {newest.total === 0 ? (
        <p className={hint}>{messages.payments.empty}</p>
      ) : (
        <PaymentSearch
          newest={newest}
          accounts={groups.flatMap(({ accounts }) =>
            accounts.map((account) => ({
              id: account.id,
              name: `${accountName(account, messages)} · ${accountLine(account, messages)}`,
            })),
          )}
          holders={groups.map(({ holder }) => ({
            id: holder?.id ?? OPEN_HOLDER,
            name: holder?.name ?? messages.accounts.holderOpenTitle,
          }))}
          years={years}
          messages={messages}
        />
      )}
    </AppPage>
  );
}
