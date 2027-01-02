import { AccountRow } from "@/app/components/AccountRow";
import { Amount } from "@/app/components/Amount";
import { AssetComparison } from "@/app/components/AssetComparison";
import { AssetsByPerson } from "@/app/components/AssetsByPerson";
import { Explained } from "@/app/components/Explained";
import { SecurityRanking } from "@/app/components/SecurityRanking";
import { Shares } from "@/app/components/Shares";
import { heading, hint, list } from "@/app/components/styles";
import { Total } from "@/app/components/Total";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { accountLine, accountName } from "@/lib/account-text";
import { returnsByKind, type AssetInYear } from "@/lib/asset-returns";
import type { Rates, TotalCurrency } from "@/lib/currency";
import { byHolder } from "@/lib/family";
import { fill, formatDay, getMessages, type Messages } from "@/lib/i18n";
import { spread, type AssetClass } from "@/lib/spread";
import { accountsFor, wealthFor } from "@/server/accounts";
import { assetsInYears } from "@/server/asset-returns";
import { requireUser } from "@/server/auth/page";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { rankedSecurities } from "@/server/trades";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).assets.title };
}

type Asset = Awaited<ReturnType<typeof wealthFor>>[number];
type Account = Exclude<Asset, { type: "property" }>;
const onlyAccounts = <A extends { type: string }>(assets: A[]) =>
  assets.filter((asset): asset is Exclude<A, { type: "property" }> => asset.type !== "property");

const sumText = "text-2xl font-bold text-rock-900";

/** Accounts in the minus, each in its own currency too. */
function Debts({
  title,
  intro,
  sum,
  accounts,
  currency,
  messages,
}: {
  title: string;
  intro: string;
  /** All together, if they count. */
  sum?: string;
  accounts: (Account & { balance: string; converted: string; holders: Account["holder"][] })[];
  currency: TotalCurrency;
  messages: Messages;
}) {
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={title} closeLabel={messages.common.close}>
          <p>{intro}</p>
        </Explained>
      </h2>
      {sum && (
        <p className={sumText}>
          <Amount amount={sum} currency={currency} messages={messages} />
        </p>
      )}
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
  all,
  currency,
  rates,
  messages,
}: {
  all: Asset[];
  currency: TotalCurrency;
  rates: Rates | null;
  messages: Messages;
}) {
  const { assets, home, loan } = messages;
  const valued = all.flatMap(({ balance, balanceDay, ...account }) =>
    balance === null || balanceDay === null ? [] : [{ ...account, balance, balanceDay }],
  );
  const result = spread(valued, currency, rates);
  const needsRates = valued.some((account) => account.currency !== currency);
  const days = onlyAccounts(valued)
    .map(({ balanceDay }) => balanceDay)
    .sort();
  const [oldest, latest] = [days[0], days.at(-1)];
  const hints: Partial<Record<AssetClass, string>> = {
    unknown: assets.unknownClassHint,
    property: assets.propertyHint,
  };
  const currencyNames = new Intl.DisplayNames(messages.intlLocale, { type: "currency" });
  return (
    <div className="space-y-8">
      {valued.length === 0 ? (
        <p className={hint}>{assets.empty}</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className={heading}>
              <Explained title={assets.sums.assets} closeLabel={messages.common.close}>
                <p>{assets.sumHints.assets}</p>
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
              <p className={sumText}>
                <Amount amount={result.assets} currency={currency} messages={messages} />
              </p>
            ) : (
              <p className="text-rock-700">{assets.notConverted}</p>
            )}
          </section>
          {result && result.byClass.length > 0 && (
            <>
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
                  hint: hints[key],
                }))}
                currency={currency}
                messages={messages}
              />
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
              intro={assets.sumHints.debts}
              sum={result.debts}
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
        </>
      )}
    </div>
  );
}

/** By year, the newest first. */
const comparisonOf = (assets: (AssetInYear & { id: string })[]) =>
  [...Map.groupBy(assets, ({ year }) => year)]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, ofYear]) => ({
      year,
      kinds: returnsByKind(ofYear),
      // A property of several is one.
      without: [...new Map(ofYear.filter(({ earned }) => !earned).map(({ id, name }) => [id, name]))].map(
        ([id, name]) => ({ id, name }),
      ),
    }));

export default async function AssetsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { assets } = messages;
  const all = await wealthFor(user.id);
  const shared = { currency: await totalsCurrencyOf(user.id), rates: await latestRates(), messages };
  const accounts = await accountsFor(user.id);
  const inYears = (await assetsInYears(user.id, accounts, shared.currency)).map(({ account, ...asset }) => ({
    ...asset,
    name: account ? `${accountName(account, messages)}, ${accountLine(account, messages)}` : asset.name,
  }));
  const ranked = (await rankedSecurities(user.id, accounts, shared.currency)).map(({ account, ...security }) => ({
    ...security,
    account: { id: account.id, line: accountLine(account, messages), holderId: account.holder?.id ?? null },
  }));
  const people = byHolder(all, user.id).filter((group) => group.accounts.some(({ balance }) => balance !== null));
  return (
    <SignedInPage user={user} messages={messages} title={assets.title} current="assets">
      <AssetsByPerson
        everybody={
          <div className="space-y-8">
            <Assets all={all} {...shared} />
            <AssetComparison years={comparisonOf(inYears)} currency={shared.currency} messages={messages} />
            <SecurityRanking securities={ranked} currency={shared.currency} messages={messages} />
          </div>
        }
        people={people.map(({ holder, accounts: own }) => {
          const name = holder?.name ?? messages.accounts.holderOpenTitle;
          return {
            id: holder?.id ?? "open",
            name,
            view: (
              <div className="space-y-8">
                <Assets all={own} {...shared} />
                <AssetComparison
                  years={comparisonOf(inYears.filter(({ holderId }) => holderId === (holder?.id ?? null)))}
                  currency={shared.currency}
                  messages={messages}
                />
                <SecurityRanking
                  securities={ranked.filter(({ account }) => account.holderId === (holder?.id ?? null))}
                  currency={shared.currency}
                  messages={messages}
                />
              </div>
            ),
          };
        })}
        messages={messages}
      />
    </SignedInPage>
  );
}
