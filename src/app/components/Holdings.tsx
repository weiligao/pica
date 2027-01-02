import type { HoldingClass } from "@/lib/holdings";
import { fill, formatAmount, formatFigure, type Messages } from "@/lib/i18n";
import { Amount } from "./Amount";
import { Explained } from "./Explained";
import { ExternalLink } from "./ExternalLink";
import { HoldingClassForm } from "./HoldingClassForm";
import { heading, hint, list, textLink } from "./styles";

interface Holding {
  id: string;
  name: string;
  isin: string | null;
  class: HoldingClass;
  units: string | null;
  price: string | null;
  currency: string;
  isPriceInPercent: boolean;
  value: string;
  accruedInterest: string | null;
  ownAccount: string | null;
  isEtf: boolean;
}

/** How many and at which price; or, for cash in another currency, how much. Null if the document doesn't say. */
export function measure(
  { units, price, currency, isPriceInPercent }: Pick<Holding, "units" | "price" | "currency" | "isPriceInPercent">,
  accountCurrency: string,
  messages: Messages,
) {
  const { priced, inPercent } = messages.holdings;
  if (units === null) {
    return null;
  }
  if (price === null) {
    return currency === accountCurrency ? null : `${currency} ${formatAmount(units, messages)}`;
  }
  return fill(isPriceInPercent ? inPercent : priced, {
    currency,
    units: formatFigure(units, messages),
    price: formatFigure(price, messages),
  });
}

/** What an account held on a day, such as the funds in a depot or a Säule 3a. `currency` is the account's. */
export function Holdings({
  holdings,
  currency,
  messages,
}: {
  holdings: Holding[];
  currency: string;
  messages: Messages;
}) {
  const { holdings: texts } = messages;
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        {holdings.length === 0 ? (
          texts.title
        ) : (
          <Explained title={texts.title} closeLabel={messages.common.close}>
            <p>{texts.hint}</p>
            {holdings.some((holding) => holding.class === "bonds") && <p>{texts.bondsHint}</p>}
            {holdings.some((holding) => holding.isin) && <p>{texts.classIntro}</p>}
          </Explained>
        )}
      </h2>
      {holdings.length === 0 ? (
        <p className={hint}>{texts.empty}</p>
      ) : (
        <ul className={list}>
          {holdings.map((holding) => {
            const details = [
              // Only a security with an ISIN is the same one everywhere, so only its class can be changed.
              holding.isin ? null : texts.classes[holding.class],
              measure(holding, currency, messages),
              holding.isin && fill(texts.isin, { isin: holding.isin }),
              holding.accruedInterest &&
                fill(texts.accrued, { amount: `${currency} ${formatAmount(holding.accruedInterest, messages)}` }),
              holding.ownAccount && fill(texts.ownAccount, { digits: holding.ownAccount }),
            ].filter((detail) => detail !== null);
            return (
              <li key={holding.id} className="px-4 py-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words">
                    <span className="block font-medium text-rock-900">{holding.name}</span>{" "}
                    {details.map((detail) => (
                      <span key={detail} className="block text-rock-600">
                        {detail}{" "}
                      </span>
                    ))}
                  </span>
                  <span className={holding.ownAccount ? "text-rock-600" : "font-medium text-rock-900"}>
                    <Amount amount={holding.value} currency={currency} messages={messages} />
                  </span>
                </div>
                {holding.isin && <HoldingClassForm holding={holding} messages={messages} />}
                {holding.isin && holding.isEtf && (
                  <p className="flex min-h-6 items-center">
                    <ExternalLink
                      href={`https://www.justetf.com/de/etf-profile.html?isin=${holding.isin}`}
                      className={`${textLink} inline-flex min-h-6 items-center`}
                      messages={messages}
                    >
                      {texts.etfPage}
                      <span className="sr-only">: {holding.name}</span>
                    </ExternalLink>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
