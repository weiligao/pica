import { accountDigits, accountName } from "@/lib/account-text";
import type { TotalCurrency } from "@/lib/currency";
import {
  ASSUMPTIONS,
  atFirst,
  extraSaving,
  livable,
  OUTLOOKS,
  RETURN_CLASSES,
  RETURN_SPREAD,
  type ReturnClass,
  simulate,
  type Assumptions,
  type PersonForecast,
  type Situation,
} from "@/lib/forecast";
import { fill, formatFigure, formatWhole, type Messages } from "@/lib/i18n";
import { fromCents, toCents, type Cents } from "@/lib/import/amounts";
import { AssumptionsForm } from "./AssumptionsForm";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { ForecastChart } from "./ForecastChart";
import { PayoutForm } from "./PayoutForm";
import { RetirementPlanForm } from "./RetirementPlanForm";
import { heading, hint, list } from "./styles";

interface Shared {
  currency: TotalCurrency;
  assumptions: Assumptions;
  year: number;
  messages: Messages;
}

const moneyIn =
  ({ currency, messages }: Shared) =>
  (cents: Cents) =>
    `${currency} ${formatWhole(fromCents(cents), messages)}`;

/** To the nearest thousand, as nobody knows savings in many years any better. */
function inThousands(cents: Cents): string {
  const thousand = BigInt(100_000);
  return fromCents(((cents + (cents < BigInt(0) ? -thousand : thousand) / BigInt(2)) / thousand) * thousand);
}

/** Whether what somebody plans to spend is covered, and what would help if not. */
function Verdict({ situation, spending, ...shared }: Shared & { situation: Situation; spending: Cents }) {
  const { assumptions, messages } = shared;
  const texts = messages.forecast;
  const money = moneyIn(shared);
  const { missingFrom } = simulate(situation, spending, "medium", assumptions);
  const amounts = { spending: money(spending), to: String(situation.lastAge), age: String(missingFrom) };
  if (missingFrom === null) {
    return <p className="text-sm font-medium text-good">{fill(texts.enough, amounts)}</p>;
  }
  const extra = extraSaving(situation, spending, assumptions);
  const missing = spending - livable(situation, "medium", assumptions);
  return (
    <div className="space-y-1 text-sm text-rock-800">
      <p className="font-medium text-alert">
        {fill(texts.notEnough, amounts)} {fill(texts.missing, { amount: money(missing) })}
      </p>
      {extra !== null && <p>{fill(texts.saveMore, { amount: money(extra) })}</p>}
    </div>
  );
}

/** The pensions and other incomes, what is paid out once, and the savings. */
function Incomes({ person, situation, ...shared }: Shared & { person: PersonForecast; situation: Situation }) {
  const { assumptions, messages } = shared;
  const texts = messages.forecast;
  const money = moneyIn(shared);
  const accountOf = (id: string) => person.accounts.find((each) => each.id === id);
  const nameOf = (id: string) => {
    const account = accountOf(id);
    return account ? `${accountName(account, messages)} ${accountDigits(account)}`.trim() : "";
  };
  const savings = situation.pots.reduce((sum, { amount }) => sum + amount, BigInt(0));
  const from = (fromAge: number) => String(Math.max(fromAge, situation.age));
  const rows = [
    ...situation.incomes.map((income) => ({
      key: income.id,
      name: income.source === "account" ? nameOf(income.id) : texts.sources[income.source],
      account: accountOf(income.id),
      when: fill(texts.fromAge, { age: from(income.fromAge) }),
      amount: fill(texts.perMonth, { amount: money(atFirst(income, situation.age, assumptions)) }),
    })),
    ...situation.payouts.map(({ id, fromAge, amount }) => ({
      key: id,
      name: nameOf(id),
      account: accountOf(id),
      when: fill(texts.once, { age: from(fromAge) }),
      amount: money(
        atFirst({ source: "account", id, fromAge, perMonth: amount, isFixed: true }, situation.age, assumptions),
      ),
    })),
    { key: "savings", account: undefined, name: texts.savings, when: texts.savingsHint, amount: money(savings) },
  ];
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.incomeTitle} closeLabel={messages.common.close}>
          <p>{texts.incomeHint}</p>
        </Explained>
      </h2>
      <dl className={list}>
        {rows.map(({ key, account, name, when, amount }) => (
          <div key={key} className="flex flex-wrap justify-between gap-x-3 px-4 py-3 text-sm text-rock-900">
            <dt className="min-w-0 break-words">
              {name} <span className="block text-rock-600">{when}</span>
            </dt>
            <dd className="ml-auto font-medium whitespace-nowrap tabular-nums">{amount}</dd>
            {account?.hasChoice && (
              <dd className="w-full">
                <PayoutForm account={account} name={name} messages={messages} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** What is missing in the calculation, so that nobody trusts it too much. */
function Gaps({
  person: { plan, accounts },
  situation,
  messages,
}: {
  person: PersonForecast;
  situation: Situation;
  messages: Messages;
}) {
  const texts = messages.forecast;
  const empty = accounts.filter(({ balance }) => balance === null).length;
  const known = new Set([...situation.incomes, ...situation.payouts].map(({ id }) => id));
  const gaps = [
    ...(plan?.ahv === null && plan.germanPension === null ? [texts.noState] : []),
    ...accounts
      .filter(({ id, type, balance }) => type === "pension_fund" && balance !== null && !known.has(id))
      .map((account) => fill(texts.noPension, { account: accountName(account, messages) })),
    ...(empty === 1 ? [texts.oneWithoutBalance] : []),
    ...(empty > 1 ? [fill(texts.withoutBalance, { count: String(empty) })] : []),
  ];
  return (
    gaps.length > 0 && (
      <ul className="space-y-1 text-sm text-alert">
        {gaps.map((gap) => (
          <li key={gap}>{gap}</li>
        ))}
      </ul>
    )
  );
}

/** One person's forecast, and the form for what it starts from. */
export function PersonRetirement({ person, ...shared }: Shared & { person: PersonForecast }) {
  const { currency, assumptions, year, messages } = shared;
  const texts = messages.forecast;
  const { plan, situations, spending, suggestion, rent, name } = person;
  const money = moneyIn(shared);
  const planCurrency = plan?.currency ?? currency;
  const form = (
    <RetirementPlanForm
      // Starts again with what is stored, once it is deleted or added.
      key={`${person.id} ${plan === null}`}
      person={{ id: person.id, name }}
      plan={plan}
      suggestion={planCurrency === currency ? suggestion : null}
      rent={planCurrency === currency ? rent : null}
      currency={planCurrency}
      year={year}
      messages={messages}
    />
  );
  const results =
    situations &&
    OUTLOOKS.map((outlook) => ({
      possible: livable(situations[outlook], outlook, assumptions),
      years: simulate(situations[outlook], spending ?? BigInt(0), outlook, assumptions).years,
    }));
  const [low, medium, high] = results ?? [];
  return (
    <div className="space-y-8">
      {plan && !situations && <p className="text-rock-700">{texts.noRate}</p>}
      {plan && situations && spending !== null && low && medium && high && (
        <>
          <section className="space-y-3">
            <h2 className={heading}>
              <Explained title={texts.possibleTitle} closeLabel={messages.common.close}>
                <p>
                  {fill(texts.possibleHint, {
                    name,
                    from: String(Math.max(plan.retirementAge, situations.medium.age)),
                    to: String(situations.medium.lastAge),
                  })}
                </p>
              </Explained>
            </h2>
            <p className="text-2xl font-bold text-rock-900 tabular-nums">{money(medium.possible)}</p>
            <p className={hint}>{fill(texts.range, { low: money(low.possible), high: money(high.possible) })}</p>
            <Verdict situation={situations.medium} spending={spending} {...shared} />
            <Gaps person={person} situation={situations.medium} messages={messages} />
          </section>
          <Incomes person={person} situation={situations.medium} {...shared} />
          <ForecastChart
            years={medium.years.map(({ age, wealth }, i) => ({
              age,
              low: inThousands(low.years[i]?.wealth ?? wealth),
              medium: inThousands(wealth),
              high: inThousands(high.years[i]?.wealth ?? wealth),
            }))}
            retirementAge={plan.retirementAge}
            currency={currency}
            messages={messages}
          />
        </>
      )}
      <Disclosure title={fill(texts.planTitle, { name })} isOpen={plan === null}>
        {form}
      </Disclosure>
    </div>
  );
}

/** What is possible for each person, and for all together. */
export function FamilyRetirement({ people, ...shared }: Shared & { people: PersonForecast[] }) {
  const { assumptions, messages } = shared;
  const texts = messages.forecast;
  const money = moneyIn(shared);
  const rows = people.map(({ id, name, plan, situations, spending }) => ({
    ...{ id, name, hasPlan: plan !== null, spending },
    possible: situations && livable(situations.medium, "medium", assumptions),
  }));
  const counted = rows.flatMap(({ possible, spending }) =>
    possible === null || spending === null ? [] : [{ possible, spending }],
  );
  const sum = (key: "possible" | "spending") => counted.reduce((all, each) => all + each[key], BigInt(0));
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.possibleTitle} closeLabel={messages.common.close}>
          <p>{texts.allHint}</p>
        </Explained>
      </h2>
      <dl className={list}>
        {rows.map(({ id, name, hasPlan, possible, spending }) => (
          <div key={id} className="flex flex-wrap justify-between gap-x-3 px-4 py-3 text-rock-900">
            <dt className="min-w-0 break-words">{name}</dt>
            {possible === null || spending === null ? (
              <dd className={hint}>{hasPlan ? texts.noRate : texts.noPlan}</dd>
            ) : (
              <dd className="text-right tabular-nums">
                {money(possible)}{" "}
                <span className="block text-sm text-rock-600">{fill(texts.planned, { amount: money(spending) })}</span>
              </dd>
            )}
          </div>
        ))}
        {counted.length > 1 && (
          <div className="flex flex-wrap justify-between gap-x-3 px-4 py-3 font-bold text-rock-900">
            <dt>{texts.all}</dt>
            <dd className="text-right tabular-nums">
              {money(sum("possible"))}{" "}
              <span className="block text-sm font-normal text-rock-600">
                {fill(texts.planned, { amount: money(sum("spending")) })}
              </span>
            </dd>
          </div>
        )}
      </dl>
      <p className={hint}>{texts.choose}</p>
    </section>
  );
}

const isReturn = (key: keyof Assumptions): key is ReturnClass => RETURN_CLASSES.some((each) => each === key);

/** What all forecasts assume, to read and to change. */
export function ForecastAssumptions({ assumptions, messages }: Pick<Shared, "assumptions" | "messages">) {
  const texts = messages.forecast;
  /** "5.00" as "5". */
  const short = (rate: string) => formatFigure(rate.replace(/\.?0+$/, ""), messages);
  const plus = (rate: string, spread: string, sign: bigint) => short(fromCents(toCents(rate) + sign * toCents(spread)));
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.assumptionsTitle} closeLabel={messages.common.close}>
          <p>{texts.assumptionsHint}</p>
        </Explained>
      </h2>
      <dl className={list}>
        {ASSUMPTIONS.map((key) => (
          <div key={key} className="flex flex-wrap justify-between gap-x-3 px-4 py-3 text-sm text-rock-900">
            <dt>{texts.rates[key]}</dt>
            <dd className="ml-auto text-right tabular-nums">
              {fill(key === "payoutTax" ? texts.percent : texts.perYear, { rate: short(assumptions[key]) })}{" "}
              {isReturn(key) && (
                <span className="block text-rock-600">
                  {fill(texts.spread, {
                    low: plus(assumptions[key], RETURN_SPREAD[key], BigInt(-1)),
                    high: plus(assumptions[key], RETURN_SPREAD[key], BigInt(1)),
                  })}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <Disclosure title={texts.rulesTitle}>
        <ul className="list-disc space-y-2 pl-5 text-sm text-rock-800">
          {texts.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </Disclosure>
      <Disclosure title={texts.change}>
        <AssumptionsForm assumptions={assumptions} messages={messages} />
      </Disclosure>
    </section>
  );
}
