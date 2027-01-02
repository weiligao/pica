import Link from "next/link";
import { ReachedAlerts } from "@/app/components/BalanceAlerts";
import { DepositEnds } from "@/app/components/DepositEnds";
import { DryRunBanner } from "@/app/components/DryRunBanner";
import { Explained } from "@/app/components/Explained";
import { MissingStatements } from "@/app/components/MissingStatements";
import { OneSidedTransfers } from "@/app/components/OneSidedTransfers";
import { Questions } from "@/app/components/Questions";
import { SettledTenancies } from "@/app/components/SettledTenancies";
import { heading, textLink } from "@/app/components/styles";
import { SuspiciousPayments } from "@/app/components/SuspiciousPayments";
import { TradeQuestions } from "@/app/components/TradeQuestions";
import { WaitingFiles } from "@/app/components/WaitingFiles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { getMessages } from "@/lib/i18n";
import { byPerson, questionGroups } from "@/lib/questions";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { balanceAlertsFor } from "@/server/balance-alerts";
import { family } from "@/server/auth/users";
import { depositEndsToConfirm } from "@/server/deadlines";
import { toCheck } from "@/server/figures";
import { currentDryRun } from "@/server/import/dry-run";
import { suspiciousPayments } from "@/server/suspicious";
import { contactsToDelete } from "@/server/tenancies";
import { oneSidedTransfers } from "@/server/transfers";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).check.title };
}

export default async function CheckPage() {
  const locale = await pageLocale();
  const user = await requireUser();
  const messages = getMessages(locale);
  const { questions, tradeQuestions, waiting, missing } = await toCheck(user.id);
  const accounts = await accountsFor(user.id);
  const places = new Map(accounts.map(({ id }, i) => [id, i]));
  const byAccount = (a: { account: { id: string } }, b: { account: { id: string } }) =>
    (places.get(a.account.id) ?? 0) - (places.get(b.account.id) ?? 0);
  const standingOut = await suspiciousPayments(user.id);
  const alerts = await balanceAlertsFor(user.id);
  const { members } = await family();
  const ended = await contactsToDelete(user.id);
  const ends = (await depositEndsToConfirm(user.id)).sort(byAccount);
  const inOrder = questions.sort((a, b) => byAccount(a, b) || a.lastDay.localeCompare(b.lastDay));
  const isDryRun = (await currentDryRun()) !== null;
  const texts = messages.check;
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} note={texts.intro} current="check">
      {isDryRun && <DryRunBanner messages={messages} />}
      <div className="space-y-8">
        <section className="space-y-5">
          <h2 className={heading}>{texts.questionsTitle}</h2>
          <Questions
            groups={questionGroups(inOrder, accounts, members, user.id)}
            members={members}
            hasOthers={tradeQuestions.length > 0}
            messages={messages}
          />
          <TradeQuestions people={byPerson(tradeQuestions.sort(byAccount), accounts, user.id)} messages={messages} />
        </section>
        <DepositEnds ends={ends} messages={messages} />
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className={heading}>
              {standingOut.length > 0 ? (
                <Explained title={texts.suspiciousTitle} closeLabel={messages.common.close}>
                  <p>{texts.suspiciousHint}</p>
                </Explained>
              ) : (
                texts.suspiciousTitle
              )}
            </h2>
            <Link href="/check/rules" prefetch={false} className={`${textLink} inline-flex min-h-6 items-center`}>
              {texts.toRules}
            </Link>
          </div>
          <SuspiciousPayments found={standingOut} messages={messages} />
        </section>
        {alerts.length > 0 && (
          <section className="space-y-3">
            <h2 className={heading}>{messages.balanceAlerts.title}</h2>
            <ReachedAlerts alerts={alerts.filter(({ isReached }) => isReached)} messages={messages} />
          </section>
        )}
        <section className="space-y-3">
          <h2 className={heading}>
            {waiting.length > 0 ? (
              <Explained title={texts.waitingTitle} closeLabel={messages.common.close}>
                <p>{texts.waitingHint}</p>
              </Explained>
            ) : (
              texts.waitingTitle
            )}
          </h2>
          <WaitingFiles files={waiting} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>
            {missing.length > 0 ? (
              <Explained title={texts.missingTitle} closeLabel={messages.common.close}>
                <p>{texts.missingHint}</p>
              </Explained>
            ) : (
              texts.missingTitle
            )}
          </h2>
          <MissingStatements missing={missing.sort(byAccount)} messages={messages} />
        </section>
        <OneSidedTransfers transfers={await oneSidedTransfers(user.id)} messages={messages} />
        <SettledTenancies tenancies={ended} messages={messages} />
      </div>
    </SignedInPage>
  );
}
