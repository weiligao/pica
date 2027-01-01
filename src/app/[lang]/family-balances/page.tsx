import Link from "next/link";
import { Amount } from "@/app/components/Amount";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { FamilyFlowChart } from "@/app/components/FamilyFlowChart";
import { heading, hint, list } from "@/app/components/styles";
import { Total } from "@/app/components/Total";
import { pageLocale } from "@/app/page-locale";
import { shortNames } from "@/lib/account-text";
import { byHolder } from "@/lib/family";
import { familyBalances } from "@/lib/family-balances";
import { fill, formatDay, getMessages, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { ratesForPayments, totalsCurrencyOf } from "@/server/currencies";
import { transfersBetweenPeople } from "@/server/transfers";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).familyBalances.title };
}

type Transfer = Awaited<ReturnType<typeof transfersBetweenPeople>>["flows"][number];
/** More are shown on request. */
const AT_ONCE = 10;

/** Each leads to the statement of the account the money left; from there, a link leads to the other side. */
function Transfers({ transfers, messages }: { transfers: Transfer[]; messages: Messages }) {
  const texts = messages.familyBalances;
  return (
    <ul className={list}>
      {transfers.map(({ id, from, to, day, currency, sum, text, statementId, fromAccount, toAccount }) => {
        const [out = "", into = ""] = shortNames([fromAccount, toAccount], messages);
        return (
          <li key={id}>
            <Link
              href={localePath(messages.locale, `/accounts/${fromAccount.id}/${statementId}`)}
              prefetch={false}
              className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
            >
              <span className="min-w-0">
                <span className="block break-words text-rock-900">
                  {fill(texts.given, { from: from.name, to: to.name })}
                </span>{" "}
                <span className="block break-words text-rock-600">
                  {formatDay(day, messages)} · {text}
                </span>{" "}
                <span className="block break-words text-rock-600">{fill(texts.accounts, { from: out, to: into })}</span>
              </span>{" "}
              <Amount amount={sum} currency={currency} messages={messages} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function FamilyBalancesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.familyBalances;
  const { flows, withoutHolder, withoutOtherSide } = await transfersBetweenPeople(user.id);
  const currency = await totalsCurrencyOf(user.id);
  const balances = familyBalances(flows, user.id, currency, await ratesForPayments(flows, currency));
  // Also those without a transfer.
  const people = byHolder(await accountsFor(user.id), user.id).flatMap(({ holder }) => holder ?? []);
  const given = balances.flatMap(({ people: [first, second], given: [one, other] }) => [
    { from: first.id, to: second.id, amount: one.converted },
    { from: second.id, to: first.id, amount: other.converted },
  ]);
  const arrows = given.flatMap(({ amount, ...arrow }) =>
    amount === null || amount === "0.00" ? [] : [{ ...arrow, amount }],
  );
  // Without a rate, arrows wouldn't compare. Between two people, the amounts alone say it all.
  const hasChart = people.length > 2 && arrows.length > 0 && given.every(({ amount }) => amount !== null);
  const notCounted = [
    withoutHolder === 1 && texts.oneWithoutHolder,
    withoutHolder > 1 && fill(texts.manyWithoutHolder, { count: String(withoutHolder) }),
    withoutOtherSide === 1 && texts.oneWithoutOtherSide,
    withoutOtherSide > 1 && fill(texts.manyWithoutOtherSide, { count: String(withoutOtherSide) }),
  ].filter((text) => text !== false);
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
        {balances.length === 0 && <p className="text-rock-700">{texts.empty}</p>}
        {hasChart && <FamilyFlowChart people={people} arrows={arrows} currency={currency} messages={messages} />}
        {balances.map(({ people: [first, second], given, more, flows: transfers }) => {
          const isConverted = given.every(({ converted }) => converted !== null);
          const rows = [
            { label: fill(texts.given, { from: first.name, to: second.name }), total: given[0] },
            { label: fill(texts.given, { from: second.name, to: first.name }), total: given[1] },
            ...(more ? [{ label: fill(texts.more, { from: more.from.name, to: more.to.name }), total: more }] : []),
          ];
          const older = transfers.slice(AT_ONCE);
          return (
            <section key={`${first.id} ${second.id}`} className="space-y-3">
              <h2 className={heading}>{fill(texts.pair, { first: first.name, second: second.name })}</h2>
              <dl className={`${list} text-sm`}>
                {rows.map(({ label, total }) => (
                  <div key={label} className="flex justify-between gap-3 px-4 py-3 text-rock-800">
                    <dt className="min-w-0 break-words">{label}</dt>
                    <dd className="shrink-0 text-right font-medium text-rock-900">
                      <Total {...total} currency={currency} messages={messages} />
                    </dd>
                  </div>
                ))}
              </dl>
              <p className={hint}>
                {isConverted && !more && `${texts.even} `}
                {fill(texts.since, { day: formatDay(transfers.at(-1)?.day ?? "", messages) })}
                {!isConverted && ` ${messages.home.notConverted}`}
                {isConverted &&
                  transfers.some((transfer) => transfer.currency !== currency) &&
                  ` ${fill(texts.converted, { currency })}`}
              </p>
              <Transfers transfers={transfers.slice(0, AT_ONCE)} messages={messages} />
              {older.length > 0 && (
                <details className="space-y-3">
                  <summary className="min-h-6 cursor-pointer text-sm text-glacier-700 hover:text-glacier-900">
                    {fill(texts.older, { count: String(older.length) })}
                  </summary>
                  <Transfers transfers={older} messages={messages} />
                </details>
              )}
            </section>
          );
        })}
        {notCounted.length > 0 && (
          <section className="space-y-2">
            <h2 className={heading}>{texts.missingTitle}</h2>
            <ul className={`${hint} list-disc space-y-1 pl-5`}>
              {notCounted.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppPage>
  );
}
