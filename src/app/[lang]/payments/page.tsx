import { PaymentSearch } from "@/app/components/PaymentSearch";
import { hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { shortNames } from "@/lib/account-text";
import { byBank, byHolder } from "@/lib/family";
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
  const atBanks = groups.flatMap(({ holder, accounts }) =>
    byBank(accounts).map((bank) => ({
      name: `${holder?.name ?? messages.accounts.holderOpenTitle} · ${bank.name}`,
      accounts: bank.accounts,
    })),
  );
  const accounts = atBanks.flatMap((group) => group.accounts);
  const names = new Map(shortNames(accounts, messages).map((name, i) => [accounts[i]?.id, name]));
  return (
    <SignedInPage user={user} messages={messages} title={messages.payments.title} current="payments">
      {newest.total === 0 ? (
        <p className={hint}>{messages.payments.empty}</p>
      ) : (
        <PaymentSearch
          newest={newest}
          accountGroups={atBanks.map((group) => ({
            name: group.name,
            choices: group.accounts.map(({ id }) => ({ id, name: names.get(id) ?? "" })),
          }))}
          holders={groups.map(({ holder }) => ({
            id: holder?.id ?? OPEN_HOLDER,
            name: holder?.name ?? messages.accounts.holderOpenTitle,
          }))}
          years={years}
          messages={messages}
        />
      )}
    </SignedInPage>
  );
}
