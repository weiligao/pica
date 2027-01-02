import { notFound } from "next/navigation";
import { AccountForm } from "@/app/components/AccountForm";
import { Amortization } from "@/app/components/Amortization";
import { Amount } from "@/app/components/Amount";
import { BalanceChart } from "@/app/components/BalanceChart";
import { BackLink } from "@/app/components/BackLink";
import { DepositTerms } from "@/app/components/DepositTerms";
import { ExternalLink } from "@/app/components/ExternalLink";
import { Holdings } from "@/app/components/Holdings";
import { DebtTitle, Loan } from "@/app/components/Loan";
import { ExpectedPensions, Worth, WorthTitle } from "@/app/components/Retirement";
import { Returns } from "@/app/components/Returns";
import { RowLink } from "@/app/components/RowLink";
import { StatementList } from "@/app/components/StatementList";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { accountLine, accountName } from "@/lib/account-text";
import { isLoan } from "@/lib/accounts";
import { expectedRepayments, repaidSoFar, yearly } from "@/lib/amortization";
import { swissToday } from "@/lib/properties";
import { fill, formatDay, getMessages } from "@/lib/i18n";
import { fromCents } from "@/lib/import/amounts";
import { ACCOUNT_IN_LINK } from "@/lib/payments";
import { accountsFor, propertiesFor } from "@/server/accounts";
import { extrasOf, plansOf } from "@/server/amortization";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { depositEndsToConfirm, depositTermsOf } from "@/server/deadlines";
import { expectedPensionsOf, holdingsOf, loanOf, missingOf, statementsOf, termsOf } from "@/server/figures";
import { returnsOf } from "@/server/trades";

/** Not the account's name, which would stay in the browser's history. */
export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).accounts.account };
}

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await pageLocale();
  const user = await requireUser();
  const messages = getMessages(locale);
  const { id } = await params;
  const account = (await accountsFor(user.id)).find((candidate) => candidate.id === id);
  if (!account) {
    notFound();
  }
  const { members } = await family();
  const statements = await statementsOf(user.id, account.id);
  const { missing, absences } = await missingOf(user.id, account.id);
  const [latest] = statements;
  const held = latest?.kind === "holdings" ? await holdingsOf(user.id, latest.id) : null;
  const returns = await returnsOf(user.id, account);
  const isValue = latest?.kind === "value";
  const terms = isValue ? await termsOf(user.id, latest.id) : null;
  const loan = latest?.kind === "loan" ? await loanOf(user.id, latest.id) : null;
  const properties =
    account.type === "mortgage"
      ? (await propertiesFor(user.id)).filter(({ mortgageIds }) => mortgageIds.includes(account.id))
      : [];
  const isCounted = account.type !== "mortgage" || properties.some(({ value }) => value !== null);
  const plans = isLoan(account.type) ? await plansOf(user.id, account.id) : [];
  const extras = isLoan(account.type) ? await extrasOf(user.id, account.id) : [];
  const before = statements.find(({ lastDay }) => latest && lastDay < latest.lastDay);
  const loanBefore = before?.kind === "loan" ? await loanOf(user.id, before.id) : null;
  const asDebt = (statement: { lastDay: string; closing: string }, of: typeof loan) => ({
    ...statement,
    repayment: of?.terms?.repayment ?? null,
    dueDay: of?.terms?.dueDay ?? null,
  });
  const repayments = latest
    ? expectedRepayments(asDebt(latest, loan), plans, extras, before ? [asDebt(before, loanBefore)] : [])
    : [];
  const deposit = account.type === "time_deposit" ? await depositTermsOf(user.id, account.id) : null;
  const suggested = deposit && (await depositEndsToConfirm(user.id)).find((end) => end.account.id === account.id);
  const expected = await expectedPensionsOf(user.id, account.id);
  const hasPayments = statements.some(({ kind }) => kind === "movements");
  const { accounts: texts } = messages;
  const titles = {
    movements: [texts.balance, texts.balancesTitle],
    holdings: [texts.worth, texts.worthsTitle],
    value: [texts.worth, texts.worthsTitle],
    loan: [messages.loan.debt, messages.loan.debtsTitle],
  } as const;
  const [onDay, overTime] = titles[latest?.kind ?? "movements"];
  const balanceTitle = fill(onDay, {
    date: account.balanceDay === null ? "" : formatDay(account.balanceDay, messages),
  });
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={accountName(account, messages)}
      current="accounts"
      above={
        <BackLink href="/accounts" className="mb-4 min-h-6">
          {texts.back}
        </BackLink>
      }
    >
      <div className="-mt-4 mb-8 space-y-2 text-sm break-words">
        <p className="text-rock-600">{accountLine(account, messages)}</p>
        {account.website && (
          <p>
            <ExternalLink href={account.website} messages={messages}>
              {fill(texts.signInAtBank, { bank: account.bank })}
            </ExternalLink>
          </p>
        )}
      </div>
      {account.balance !== null && account.balanceDay !== null && (
        <div className="mb-8">
          <span className="block text-2xl font-bold text-rock-900">
            <Amount amount={account.balance} currency={account.currency} messages={messages} />
          </span>{" "}
          <span className="block text-sm text-rock-600">
            {isValue && <WorthTitle title={balanceTitle} type={account.type} messages={messages} />}
            {isLoan(account.type) && <DebtTitle title={balanceTitle} isCounted={isCounted} messages={messages} />}
            {!isValue && !isLoan(account.type) && balanceTitle}
          </span>
        </div>
      )}
      {account.type === "mortgage" && (
        <div className="mb-10 space-y-3">
          {properties.map(({ id: of, name }) => (
            <RowLink key={of} href={`/properties/${of}`}>
              <span className="min-w-0 break-words">{name}</span>
            </RowLink>
          ))}
          {properties.length === 0 && <RowLink href="/properties">{messages.properties.title}</RowLink>}
        </div>
      )}
      {(hasPayments || statements.length > 1 || repayments.length > 0) && (
        <div className="mb-10 space-y-6">
          <BalanceChart
            title={overTime}
            statements={statements.map(({ id: statementId, lastDay, closing }) => ({
              id: statementId,
              lastDay,
              closing,
            }))}
            expected={yearly(repayments).map(({ day, debt }) => ({ day, balance: fromCents(-debt) }))}
            gaps={[...missing, ...absences].map(({ firstDay }) => ({ firstDay }))}
            currency={account.currency}
            messages={messages}
          />
          {hasPayments && <RowLink href={`/payments#${ACCOUNT_IN_LINK}${account.id}`}>{texts.toPayments}</RowLink>}
        </div>
      )}
      {deposit && (
        <div className="mb-10">
          <DepositTerms accountId={account.id} {...deposit} suggested={suggested ?? undefined} messages={messages} />
        </div>
      )}
      {held && (
        <div className="mb-10">
          <Holdings holdings={held} currency={account.currency} messages={messages} />
        </div>
      )}
      {(returns.years.length > 0 || returns.trades.length > 0) && (
        <div className="mb-10">
          <Returns {...returns} currency={account.currency} messages={messages} />
        </div>
      )}
      {isValue && (
        <div className="mb-10 empty:hidden">
          <Worth value={latest.closing} terms={terms} currency={account.currency} messages={messages} />
        </div>
      )}
      {loan && account.balance !== null && (
        <div className="mb-10 space-y-6 empty:hidden">
          <Loan loan={loan} debt={account.balance} currency={account.currency} messages={messages} />
        </div>
      )}
      {isLoan(account.type) && (
        <div className="mb-10">
          <Amortization
            accountId={account.id}
            currency={account.currency}
            soFar={repaidSoFar(statements)}
            expected={repayments}
            plans={plans}
            extras={extras}
            terms={loan?.terms ?? null}
            today={swissToday()}
            messages={messages}
          />
        </div>
      )}
      {expected.length > 0 && (
        <div className="mb-10">
          <ExpectedPensions expected={expected} currency={account.currency} messages={messages} />
        </div>
      )}
      <section className="mb-10 space-y-3">
        <h2 className={heading}>{texts.statementsTitle}</h2>
        <StatementList
          accountId={account.id}
          statements={statements}
          missing={missing}
          absences={absences}
          messages={messages}
        />
      </section>
      <AccountForm
        id={account.id}
        bank={account.bank}
        details={{
          name: account.name,
          type: account.type,
          holder: account.holder?.id ?? null,
          website: account.website,
        }}
        members={members}
        printedName={latest?.printedName ?? null}
        messages={messages}
      />
    </SignedInPage>
  );
}
