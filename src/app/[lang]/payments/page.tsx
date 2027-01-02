import { PaymentSearch } from "@/app/components/PaymentSearch";
import { hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { shortNames } from "@/lib/account-text";
import { byHolder } from "@/lib/family";
import { getMessages } from "@/lib/i18n";
import { OPEN_HOLDER } from "@/lib/payments";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { commonCategories, findPayments, paymentYears } from "@/server/payments";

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
  const accounts = groups.flatMap((group) => group.accounts);
  const names = shortNames(accounts, messages);
  return (
    <SignedInPage user={user} messages={messages} title={messages.payments.title} current="payments">
      {newest.total === 0 ? (
        <p className={hint}>{messages.payments.empty}</p>
      ) : (
        <PaymentSearch
          newest={newest}
          accounts={accounts.map(({ id }, i) => ({ id, name: names[i] ?? "" }))}
          holders={groups.map(({ holder }) => ({
            id: holder?.id ?? OPEN_HOLDER,
            name: holder?.name ?? messages.accounts.holderOpenTitle,
          }))}
          years={years}
          commonCategories={await commonCategories(user.id)}
          messages={messages}
        />
      )}
    </SignedInPage>
  );
}
