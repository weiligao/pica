import { AccountRow } from "@/app/components/AccountRow";
import { Amount } from "@/app/components/Amount";
import { AppPage } from "@/app/components/AppPage";
import { AssetsByPerson } from "@/app/components/AssetsByPerson";
import { BackLink } from "@/app/components/BackLink";
import { Explained } from "@/app/components/Explained";
import { RowLink } from "@/app/components/RowLink";
import { Shares } from "@/app/components/Shares";
import { heading, hint, list } from "@/app/components/styles";
import { Total } from "@/app/components/Total";
import { pageLocale } from "@/app/page-locale";
import type { Rates, TotalCurrency } from "@/lib/currency";
import { byHolder } from "@/lib/family";
import { fill, formatDay, getMessages, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { byDay, inOnePiece, spread } from "@/lib/spread";
import { wealthFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).assets.title };
}

type Asset = Awaited<ReturnType<typeof wealthFor>>[number];
type Account = Exclude<Asset, { type: "property" }>;
const onlyAccounts = <A extends { type: string }>(assets: A[]) =>
  assets.filter((asset): asset is Exclude<A, { type: "property" }> => asset.type !== "property");

/** Accounts in the minus, each in its own currency too. */
function Debts({
  title,
  intro,
  accounts,
  currency,
  messages,
}: {
  title: string;
  intro?: string;
  accounts: (Account & { balance: string; converted: string; holders: Account["holder"][] })[];
  currency: TotalCurrency;
  messages: Messages;
}) {
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        {intro ? (
          <Explained title={title} closeLabel={messages.common.close}>
            <p>{intro}</p>
          </Explained>
        ) : (
          title
        )}
      </h2>
      <ul className={list}>
        {accounts.map((account) => (
          <AccountRow key={account.id} account={account} messages={messages}>
            <span className="block font-medium text-rock-900">
              <Total
                sums={[{ currency: account.currency, sum: account.balance }]}
                converted={account.converted}
                currency={currency}
                messages={messages}
              />
            </span>{" "}
            <span className="block text-sm text-rock-600">
              {account.holders.map((holder) => holder?.name ?? messages.accounts.holderOpenTitle).join(", ")}
            </span>
          </AccountRow>
        ))}
      </ul>
    </section>
  );
}

/** How the money on these accounts is spread: everybody's, or one person's. */
function Assets({
  title,
  isEverybody,
  all,
  currency,
  rates,
  messages,
}: {
  title: string;
  isEverybody: boolean;
  all: Asset[];
  currency: TotalCurrency;
  rates: Rates | null;
  messages: Messages;
}) {
  const { assets, home, loan } = messages;
  const valued = all.flatMap(({ balance, balanceDay, ...account }) =>
    balance === null || balanceDay === null ? [] : [{ ...account, balance, balanceDay }],
  );
  const accounts = inOnePiece(onlyAccounts(valued));
  const withoutBalance = onlyAccounts(all).filter(({ balance }) => balance === null);
  const result = spread(valued, currency, rates);
  const needsRates = valued.some((account) => account.currency !== currency);
  const days = byDay(accounts);
  const [latest, oldest] = [days[0]?.day, days.at(-1)?.day];
  const currencyNames = new Intl.DisplayNames(messages.intlLocale, { type: "currency" });
  return (
    <div className="space-y-8">
      {valued.length === 0 ? (
        <p className={hint}>{assets.empty}</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className={heading}>
              <Explained title={title} closeLabel={messages.common.close}>
                <p>{home.totalHint}</p>
                {latest && oldest && (
                  <p>
                    {latest === oldest
                      ? fill(assets.oneDay, { day: formatDay(latest, messages) })
                      : fill(assets.severalDays, {
                          oldest: formatDay(oldest, messages),
                          latest: formatDay(latest, messages),
                        })}
                  </p>
                )}
                {needsRates && result && rates && (
                  <p>{fill(home.converted, { currency, date: formatDay(rates.day, messages) })}</p>
                )}
              </Explained>
            </h2>
            {result ? (
              <dl className={list}>
                {(["assets", "debts", "together"] as const).map((key) => (
                  <div key={key} className="flex justify-between gap-3 px-4 py-3 last:font-bold">
                    <dt className="min-w-0 text-rock-900">
                      {key === "together" ? (
                        assets.sums[key]
                      ) : (
                        <Explained title={assets.sums[key]} closeLabel={messages.common.close}>
                          <p>{assets.sumHints[key]}</p>
                        </Explained>
                      )}
                    </dt>
                    <dd className="shrink-0 text-right text-rock-900">
                      <Total {...result[key]} currency={currency} messages={messages} />
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-rock-700">{assets.notConverted}</p>
            )}
          </section>
          {result && result.byType.length > 0 && (
            <>
              <Shares
                title={assets.byType}
                parts={result.byType.map(({ type, converted, share }) => ({
                  converted,
                  share,
                  key: type,
                  name: { ...messages.accountTypes, other: assets.otherType, property: assets.property }[type],
                  hint: { ...messages.accountTypeHints, other: undefined, property: assets.propertyHint }[type],
                }))}
                currency={currency}
                messages={messages}
              />
              <Shares
                title={assets.byClass}
                intro={valued.some((asset) => asset.held) ? assets.byClassHint : undefined}
                parts={result.byClass.map(({ class: key, ...part }) => ({
                  ...part,
                  key,
                  name: {
                    ...messages.accountTypes,
                    ...messages.holdings.classes,
                    cash: assets.cash,
                    property: assets.property,
                    unknown: assets.unknownClass,
                  }[key],
                  hint: key === "unknown" ? assets.unknownClassHint : undefined,
                }))}
                currency={currency}
                messages={messages}
              />
              {isEverybody && (
                <Shares
                  title={assets.byHolder}
                  parts={result.byHolder.map(({ holder, converted, share }) => ({
                    converted,
                    share,
                    key: holder?.id ?? "open",
                    name: holder?.name ?? messages.accounts.holderOpenTitle,
                  }))}
                  currency={currency}
                  messages={messages}
                />
              )}
              <Shares
                title={assets.byCurrency}
                parts={result.byCurrency.map(({ currency: code, ...part }) => ({
                  ...part,
                  key: code,
                  name: currencyNames.of(code) ?? code,
                }))}
                currency={currency}
                messages={messages}
              />
            </>
          )}
          {result && result.debtAccounts.length > 0 && (
            <Debts
              title={assets.sums.debts}
              accounts={onlyAccounts(result.debtAccounts)}
              currency={currency}
              messages={messages}
            />
          )}
          {result && result.mortgageAccounts.length > 0 && (
            <Debts
              title={loan.mortgages}
              intro={loan.notCounted}
              accounts={onlyAccounts(result.mortgageAccounts)}
              currency={currency}
              messages={messages}
            />
          )}
          {isEverybody && (
            <RowLink href={localePath(messages.locale, "/properties")}>{messages.properties.title}</RowLink>
          )}
          {accounts.length + withoutBalance.length > 0 && (
            <section className="space-y-3">
              <h2 className={heading}>
                <Explained title={assets.daysTitle} closeLabel={messages.common.close}>
                  <p>{assets.daysHint}</p>
                </Explained>
              </h2>
              {days.map(({ day, accounts: ofDay }) => (
                <div key={day} className="space-y-2">
                  <h3 className="text-sm font-medium text-rock-700">{formatDay(day, messages)}</h3>
                  <ul className={list}>
                    {ofDay.map((account) => (
                      <AccountRow key={account.id} account={account} messages={messages}>
                        <span className="text-rock-900">
                          <Amount amount={account.balance} currency={account.currency} messages={messages} />
                        </span>
                      </AccountRow>
                    ))}
                  </ul>
                </div>
              ))}
              {withoutBalance.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-rock-700">{assets.notCounted}</h3>
                  <ul className={list}>
                    {withoutBalance.map((account) => (
                      <AccountRow key={account.id} account={account} messages={messages}>
                        <span className={hint}>{messages.accounts.noBalance}</span>
                      </AccountRow>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default async function AssetsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { assets, home, nav } = messages;
  const all = await wealthFor(user.id);
  const shared = { currency: await totalsCurrencyOf(user.id), rates: await latestRates(), messages };
  const people = byHolder(all, user.id).filter((group) => group.accounts.some(({ balance }) => balance !== null));
  return (
    <AppPage
      messages={messages}
      title={assets.title}
      current="home"
      above={
        <BackLink href={localePath(locale, "/")} className="mb-4 min-h-6">
          {nav.home}
        </BackLink>
      }
    >
      <AssetsByPerson
        everybody={<Assets title={home.totalTitle} isEverybody all={all} {...shared} />}
        people={people.map(({ holder, accounts }) => {
          const name = holder?.name ?? messages.accounts.holderOpenTitle;
          return {
            id: holder?.id ?? "open",
            name,
            view: <Assets title={name} isEverybody={false} all={accounts} {...shared} />,
          };
        })}
        messages={messages}
      />
    </AppPage>
  );
}
