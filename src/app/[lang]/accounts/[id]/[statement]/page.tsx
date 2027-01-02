import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Amount } from "@/app/components/Amount";
import { BackLink } from "@/app/components/BackLink";
import { CategoryForm } from "@/app/components/CategoryForm";
import { CompanyExpenseForm } from "@/app/components/CompanyExpenseForm";
import { DepositFigures } from "@/app/components/DepositFigures";
import { Explained } from "@/app/components/Explained";
import { LinkedRow } from "@/app/components/LinkedRow";
import { OneDriveLink } from "@/app/components/OneDriveLink";
import { Holdings } from "@/app/components/Holdings";
import { DebtTitle, Loan } from "@/app/components/Loan";
import { PaymentPropertyForm } from "@/app/components/PaymentPropertyForm";
import { ExpectedPensions, Worth, WorthTitle } from "@/app/components/Retirement";
import { heading, hint, list, textLink } from "@/app/components/styles";
import { UndoImport } from "@/app/components/UndoImport";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { accountDigits, accountLine, accountName } from "@/lib/account-text";
import { canBeCompanyExpense } from "@/lib/company-expenses";
import { fill, formatAmount, formatDay, formatPeriod, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { paymentAnchor, paymentPath } from "@/lib/payment-link";
import { canBeOfProperty } from "@/lib/rent";
import { requireUser } from "@/server/auth/page";
import { expectedPensionsOf, holdingsOf, loanOf, statementWithPayments, termsOf } from "@/server/figures";
import { propertyNames } from "@/server/properties";
import { transfersFor } from "@/server/transfers";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).statement.title };
}

export default async function StatementPage({ params }: { params: Promise<{ id: string; statement: string }> }) {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { id, statement: statementId } = await params;
  const statement = z.uuid().safeParse(statementId).success ? await statementWithPayments(user.id, statementId) : null;
  if (statement?.account.id !== id) {
    notFound();
  }
  const { account, document, kind, opening, closing, payments, newNumber } = statement;
  const texts = messages.statement;
  const held = kind === "holdings" ? await holdingsOf(user.id, statementId) : null;
  const closingTexts = {
    movements: texts.closing,
    holdings: messages.holdings.total,
    value: texts.value,
    loan: messages.loan.debtOnly,
  };
  const isValue = kind === "value";
  const terms = isValue ? await termsOf(user.id, statementId) : null;
  const loan = kind === "loan" ? await loanOf(user.id, statementId) : null;
  // Only a time deposit's statement of payments has some.
  const deposit = kind === "movements" ? (await loanOf(user.id, statementId)).terms : null;
  const expected = await expectedPensionsOf(user.id, id, statementId);
  const transfers = await transfersFor(user.id);
  const allProperties = await propertyNames(user.id);
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={formatPeriod(statement, messages)}
      current="accounts"
      above={
        <BackLink href={localePath(locale, `/accounts/${id}`)} className="mb-4 min-h-6">
          {texts.back}
        </BackLink>
      }
    >
      <p className="-mt-4 mb-8 text-sm break-words text-rock-600">
        {accountName(account, messages)} · {accountLine(account, messages)}
      </p>
      <dl className="mb-8 space-y-1 text-sm text-rock-800">
        {[...(opening === null ? [] : [[texts.opening, opening] as const]), [closingTexts[kind], closing] as const].map(
          ([term, amount]) => (
            <div key={term} className="flex justify-between gap-3">
              <dt>
                {isValue && <WorthTitle title={term} type={account.type} messages={messages} />}
                {loan && <DebtTitle title={term} messages={messages} />}
                {!isValue && !loan && term}
              </dt>
              <dd className="font-medium text-rock-900">
                <Amount amount={amount} currency={account.currency} messages={messages} />
              </dd>
            </div>
          ),
        )}
      </dl>
      {held && <Holdings holdings={held} currency={account.currency} messages={messages} />}
      {isValue && <Worth value={closing} terms={terms} currency={account.currency} messages={messages} />}
      {loan && (
        <div className="space-y-6">
          <Loan loan={loan} debt={closing} currency={account.currency} messages={messages} />
        </div>
      )}
      {deposit && (
        <div className="mb-8">
          <DepositFigures terms={{ rate: deposit.rate, lastDay: deposit.fixedUntil }} messages={messages} />
        </div>
      )}
      {kind === "movements" && (
        <section className="space-y-3">
          <h2 className={heading}>
            {payments.length === 0 ? (
              texts.paymentsTitle
            ) : (
              <Explained title={texts.paymentsTitle} closeLabel={messages.common.close}>
                <p>{messages.categoryForm.intro}</p>
                {payments.some((payment) => transfers.has(payment.id)) && <p>{texts.transferHint}</p>}
              </Explained>
            )}
          </h2>
          {payments.length === 0 ? (
            <p className={hint}>{texts.paymentsEmpty}</p>
          ) : (
            <ul className={list}>
              {payments.map(
                ({ id: paymentId, day, amount, text, payee, category, isCompanyExpense, repaidPart, properties }) => {
                  const other = transfers.get(paymentId);
                  return (
                    <LinkedRow
                      key={paymentId}
                      id={paymentAnchor(paymentId)}
                      className="px-4 py-3 text-sm text-rock-800"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block break-words text-rock-900">{text}</span>{" "}
                          <span className="block text-rock-600">{formatDay(day, messages)}</span>
                        </span>{" "}
                        <Amount amount={amount} messages={messages} />
                      </div>
                      {other && (
                        <p className="break-words text-rock-600">
                          {amount.startsWith("-") ? texts.transferTo : texts.transferFrom}{" "}
                          <Link
                            href={paymentPath(locale, other.account.id, other.statementId, other.id)}
                            prefetch={false}
                            className={textLink}
                          >
                            {accountName(other.account, messages)} {accountDigits(other.account)}
                          </Link>
                        </p>
                      )}
                      {repaidPart && (
                        <p>
                          <Link
                            href={localePath(locale, "/company-expenses")}
                            prefetch={false}
                            className={`${textLink} inline-flex min-h-6 items-center`}
                          >
                            {fill(messages.companyExpenses.salaryPart, { amount: formatAmount(repaidPart, messages) })}
                          </Link>
                        </p>
                      )}
                      {isCompanyExpense && (
                        <p>
                          <Link
                            href={localePath(locale, "/company-expenses")}
                            prefetch={false}
                            className={`${textLink} inline-flex min-h-6 items-center`}
                          >
                            {amount.startsWith("-")
                              ? messages.companyExpenses.expense
                              : messages.companyExpenses.repayment}
                          </Link>
                        </p>
                      )}
                      {allProperties
                        .filter((property) => properties.some(({ propertyId }) => propertyId === property.id))
                        .map((property) => (
                          <p key={property.id} className="break-words">
                            <Link
                              href={localePath(locale, `/properties/${property.id}`)}
                              prefetch={false}
                              className={`${textLink} inline-flex min-h-6 items-center`}
                            >
                              {property.name}
                            </Link>
                          </p>
                        ))}
                      <CategoryForm
                        payment={{ id: paymentId, text, payee, category }}
                        messages={messages}
                        // Neither for a transfer: marking a card's bill as well would count its payments twice.
                        below={
                          <>
                            {!other &&
                              allProperties.length > 0 &&
                              (properties.length > 0 || canBeOfProperty(category)) && (
                                <PaymentPropertyForm
                                  payment={{ id: paymentId, text, payee, chosen: properties }}
                                  properties={allProperties}
                                  messages={messages}
                                />
                              )}
                            {(isCompanyExpense || (!other && canBeCompanyExpense(category))) && !repaidPart && (
                              <CompanyExpenseForm
                                payment={{ id: paymentId, text, amount, isCompanyExpense }}
                                messages={messages}
                              />
                            )}
                          </>
                        }
                      />
                    </LinkedRow>
                  );
                },
              )}
            </ul>
          )}
        </section>
      )}
      {expected.length > 0 && (
        <div className="mt-8">
          <ExpectedPensions expected={expected} currency={account.currency} messages={messages} />
        </div>
      )}
      <p className={`${hint} mt-3 break-words`}>
        {fill(texts.file, document)} <OneDriveLink fileId={document.onedriveId} messages={messages} />
      </p>
      {user.isOwner && (
        <div className="mt-8 space-y-6">
          <UndoImport
            documentId={document.id}
            confirm={{
              title: fill(texts.confirmUndo.title, { period: formatPeriod(statement, messages) }),
              text: statement.isShared ? texts.confirmUndo.textShared : texts.confirmUndo.text,
            }}
            messages={messages}
          />
          {newNumber && (
            <section className="space-y-3">
              <p className={hint}>{texts.newNumber}</p>
              <UndoImport
                documentId={document.id}
                flagId={newNumber.flagId}
                confirm={{
                  title: fill(texts.confirmOther.title, { account: accountName(account, messages) }),
                  text: fill(texts.confirmOther.text, {
                    periods: newNumber.statements.map((other) => formatPeriod(other, messages)).join(", "),
                  }),
                }}
                messages={messages}
              />
            </section>
          )}
        </div>
      )}
    </SignedInPage>
  );
}
