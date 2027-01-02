"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { accountDigits, accountName } from "@/lib/account-text";
import { categoryChoices } from "@/lib/category-text";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { paymentPath } from "@/lib/payment-link";
import {
  ACCOUNT_IN_LINK,
  MAX_SEARCH_LENGTH,
  OPEN_CATEGORY,
  type FoundPayments,
  type PaymentFilters,
  type PaymentPlace,
  type PaymentSums,
} from "@/lib/payments";
import { Amount } from "./Amount";
import { CheckList, type ChoiceGroup } from "./CheckList";
import { chip, Chips, type Choice } from "./Chips";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { PaymentChart } from "./PaymentChart";
import { PeriodSelect } from "./PeriodSelect";
import { field, hint, list, primaryButton, secondaryButton, textLink } from "./styles";
import { Total } from "./Total";
import { send } from "./useAction";

/** Under this key, the browser keeps the filters with the page's place in its history: for the way back, and never sent. */
const KEPT = "paymentChoices";
const keptFilters = () =>
  (window.history.state as { [KEPT]?: PaymentFilters } | null)?.[KEPT] ?? ({} satisfies PaymentFilters);

const find = (filters: PaymentFilters, after?: PaymentPlace) =>
  send<FoundPayments>("POST", "/api/payments", { filters, after });

function Labeled({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-rock-900">
        {label}
      </label>
      {children}
    </div>
  );
}

/** What the payments found add up to, also those not shown yet. With one direction, only that one. */
function Sums({
  sums: { currency, in: moneyIn, out: moneyOut, both, leftOut, companyExpenses, hasSalaryParts },
  direction,
  messages: m,
}: {
  sums: PaymentSums;
  direction: PaymentFilters["direction"];
  messages: Messages;
}) {
  const texts = m.payments;
  const rows = [
    ...(direction === "out" ? [] : [{ label: texts.moneyIn, flow: moneyIn }]),
    ...(direction === "in" ? [] : [{ label: texts.moneyOut, flow: moneyOut }]),
    ...(direction ? [] : [{ label: texts.difference, flow: both }]),
  ];
  const needsRates = both.sums.some((sum) => sum.currency !== currency);
  return (
    <div className="space-y-2">
      <dl className={`${list} text-sm`}>
        {rows.map(({ label, flow }) => (
          <div key={label} className="flex justify-between gap-3 px-4 py-3 text-rock-800">
            <dt className="min-w-0 break-words">{label}</dt>
            <dd className="text-right font-medium text-rock-900">
              <Total sums={flow.sums} converted={flow.converted} currency={currency} messages={m} />
            </dd>
          </div>
        ))}
      </dl>
      {leftOut > 0 && (
        <p className={hint}>{leftOut === 1 ? texts.oneLeftOut : fill(texts.manyLeftOut, { count: String(leftOut) })}</p>
      )}
      {companyExpenses > 0 && (
        <p className={hint}>
          {companyExpenses === 1
            ? texts.oneCompanyExpense
            : fill(texts.manyCompanyExpenses, { count: String(companyExpenses) })}
        </p>
      )}
      {hasSalaryParts && <p className={hint}>{texts.salaryParts}</p>}
      {needsRates && (
        <div className={hint}>
          {both.converted === null ? (
            m.home.notConverted
          ) : (
            <Explained title={fill(texts.converted, { currency })} closeLabel={m.common.close}>
              <p>{texts.convertedHint}</p>
            </Explained>
          )}
        </div>
      )}
    </div>
  );
}

/** With one more choice, or without it if it was there. None is left out of the filters. */
const toggled = <Id extends string>(chosen: Id[] | undefined, id: Id): Id[] | undefined => {
  const next = chosen?.includes(id) ? chosen.filter((each) => each !== id) : [...(chosen ?? []), id];
  return next.length > 0 ? next : undefined;
};

const NO_PERIOD = { firstDay: undefined, lastDay: undefined };
const daysOf = (year: string) => ({ firstDay: `${year}-01-01`, lastDay: `${year}-12-31` });

/** All payments, some at a time, with a search and filters. Choosing a filter searches at once. */
export function PaymentSearch({
  newest,
  accountGroups,
  holders,
  years,
  messages: m,
}: {
  /** Without any filter. */
  newest: FoundPayments;
  /** By person and bank, as on the page of accounts. */
  accountGroups: ChoiceGroup[];
  holders: Choice[];
  /** Those with payments, newest first. */
  years: string[];
  messages: Messages;
}) {
  const texts = m.payments;
  const accounts = accountGroups.flatMap(({ choices }) => choices);
  /** As chosen and typed; `found.filters` are those of the payments shown. */
  const [wanted, setWanted] = useState<PaymentFilters>({});
  const [found, setFound] = useState<FoundPayments & { filters: PaymentFilters }>({ ...newest, filters: {} });
  /** Chosen, but maybe without a day yet. */
  const [isOwnPeriod, setIsOwnPeriod] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchField = useRef<HTMLInputElement>(null);
  /** Counts what was asked for, as only the answer to the latest counts. */
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function load(ask: () => Promise<FoundPayments>, show: (answer: FoundPayments) => void) {
    latest.current += 1;
    const own = latest.current;
    setIsBusy(true);
    setError(null);
    try {
      const answer = await ask();
      if (own === latest.current) {
        show(answer);
      }
    } catch (reason) {
      if (own === latest.current) {
        setError(reason instanceof Error && reason.message === "429" ? m.auth.tooMany : m.auth.failed);
      }
    }
    if (own === latest.current) {
      setIsBusy(false);
    }
  }
  const search = (filters: PaymentFilters) => {
    clearTimeout(timer.current);
    return load(
      () => find(filters),
      (answer) => {
        setFound({ ...answer, filters });
        // Without the account of a link here, as it is one of the filters now.
        window.history.replaceState({ ...window.history.state, [KEPT]: filters }, "", window.location.pathname);
      },
    );
  };
  /** Leaves a search that is about to start alone: its answer then replaces this one. */
  const more = () =>
    load(
      () => {
        const last = found.payments.at(-1);
        return find(found.filters, last && { day: last.day, statementId: last.statementId, position: last.position });
      },
      (next) =>
        setFound({
          ...next,
          sums: found.sums,
          filters: found.filters,
          payments: [...found.payments, ...next.payments],
        }),
    );

  useEffect(() => {
    const linked = accounts.find(({ id }) => window.location.hash === `#${ACCOUNT_IN_LINK}${id}`);
    const kept = linked ? { accountIds: [linked.id] } : keptFilters();
    if (Object.keys(kept).length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows them, so not while rendering.
      setWanted(kept);
      void search(kept);
    }
    return () => {
      // An answer that comes after leaving would be kept with the next page.
      clearTimeout(timer.current);
      latest.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on coming back to the page.
  }, []);

  /** An empty field is no filter. */
  const changed = (part: PaymentFilters): PaymentFilters =>
    Object.fromEntries(Object.entries({ ...wanted, ...part }).filter(([, value]) => value));
  /** Waits a moment, as arrow keys go through the choices one by one, and a day is typed in parts. */
  const choose = (part: PaymentFilters, wait = 200) => {
    const filters = changed(part);
    setWanted(filters);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void search(filters), wait);
  };

  const { text = "", accountIds, holders: people, firstDay, lastDay, direction, categories: kinds } = wanted;
  type CategoryChoice = { id: NonNullable<PaymentFilters["categories"]>[number]; name: string };
  const categories: { name: string | null; choices: CategoryChoice[] }[] = [
    { name: null, choices: [{ id: OPEN_CATEGORY, name: m.categoryForm.open }] },
    ...categoryChoices(m).map(({ name, choices }) => ({
      name,
      choices: choices.map(([id, text]) => ({ id, name: text })),
    })),
  ];
  const allCategories = categories.flatMap(({ choices }) => choices);
  const directions: { id: "in" | "out"; name: string }[] = [
    { id: "in", name: texts.moneyIn },
    { id: "out", name: texts.moneyOut },
  ];
  const year = years.find((each) => firstDay === daysOf(each).firstDay && lastDay === daysOf(each).lastDay);
  const hasOwnPeriod = isOwnPeriod || (!year && Boolean(firstDay ?? lastDay));
  const nameOf = (choices: Choice[], id: string) => choices.find((each) => each.id === id)?.name ?? id;
  const active: { label: string; clear: PaymentFilters }[] = [
    // The text only counts once it is searched for.
    ...(found.filters.text
      ? [{ label: fill(m.common.quoted, { text: found.filters.text }), clear: { text: undefined } }]
      : []),
    ...(people ?? []).map((id) => ({ label: nameOf(holders, id), clear: { holders: toggled(people, id) } })),
    ...(direction ? [{ label: nameOf(directions, direction), clear: { direction: undefined } }] : []),
    ...(year ? [{ label: year, clear: NO_PERIOD }] : []),
    ...(firstDay && !year
      ? [{ label: fill(texts.since, { date: formatDay(firstDay, m) }), clear: { firstDay: undefined } }]
      : []),
    ...(lastDay && !year
      ? [{ label: fill(texts.until, { date: formatDay(lastDay, m) }), clear: { lastDay: undefined } }]
      : []),
    ...(kinds ?? []).map((id) => ({ label: nameOf(allCategories, id), clear: { categories: toggled(kinds, id) } })),
    ...(accountIds ?? []).map((id) => ({
      label: nameOf(accounts, id),
      clear: { accountIds: toggled(accountIds, id) },
    })),
  ];

  const day = (name: "firstDay" | "lastDay", label: string) => (
    <Labeled id={name} label={label}>
      <input
        id={name}
        type="date"
        className={field}
        value={wanted[name] ?? ""}
        onChange={(event) => choose({ [name]: event.target.value }, 700)}
      />
    </Labeled>
  );

  return (
    <div className="space-y-6">
      <form
        role="search"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void search(wanted);
        }}
      >
        <div className="space-y-1">
          <div className="text-sm font-medium text-rock-900">
            <Explained title={texts.search} titleId="text-title" closeLabel={m.common.close}>
              <p>{texts.searchHint}</p>
            </Explained>
          </div>
          <div className="flex gap-3">
            <input
              ref={searchField}
              id="text"
              type="search"
              className={`${field} min-w-0`}
              value={text}
              onChange={(event) => setWanted(changed({ text: event.target.value }))}
              maxLength={MAX_SEARCH_LENGTH}
              autoComplete="off"
              aria-labelledby="text-title"
            />
            <button type="submit" className={`${primaryButton} shrink-0`}>
              {texts.submit}
            </button>
          </div>
        </div>
        <details className="rounded-md border border-rock-200 bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-rock-900 hover:bg-rock-100">
            {texts.filters}
          </summary>
          <div className="space-y-4 px-4 pt-1 pb-4">
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              {holders.length > 1 && (
                <Chips
                  name="holder"
                  label={texts.holder}
                  all={texts.allHolders}
                  choices={holders}
                  values={people ?? [""]}
                  isMultiple
                  onChoose={(id) => choose({ holders: id ? toggled(people, id) : undefined })}
                />
              )}
              <Chips
                name="direction"
                label={texts.direction}
                all={texts.bothDirections}
                choices={directions}
                values={[direction ?? ""]}
                onChoose={(id) => choose({ direction: directions.find((each) => each.id === id)?.id })}
              />
            </div>
            <div className="space-y-4">
              <PeriodSelect
                years={years}
                value={hasOwnPeriod ? "own" : (year ?? "")}
                hasOwn
                messages={m}
                onChoose={(id) => {
                  setIsOwnPeriod(id === "own");
                  if (id !== "own") {
                    choose(id ? daysOf(id) : NO_PERIOD);
                  }
                }}
              />
              {hasOwnPeriod && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {day("firstDay", texts.firstDay)}
                  {day("lastDay", texts.lastDay)}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <CheckList
                name="category"
                label={texts.category}
                all={texts.allCategories}
                some={fill(texts.chosen, { count: String(kinds?.length ?? 0) })}
                groups={categories}
                values={kinds ?? []}
                onChoose={(id) => {
                  const kind = allCategories.find((each) => each.id === id);
                  choose({ categories: kind && toggled(kinds, kind.id) });
                }}
              />
              <CheckList
                name="account"
                label={texts.account}
                all={texts.allAccounts}
                some={fill(texts.chosen, { count: String(accountIds?.length ?? 0) })}
                groups={accountGroups}
                values={accountIds ?? []}
                onChoose={(id) => choose({ accountIds: id ? toggled(accountIds, id) : undefined })}
              />
            </div>
          </div>
        </details>
      </form>
      <div className="space-y-3">
        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {active.map(({ label, clear }) => (
              <button
                key={label}
                type="button"
                aria-label={fill(texts.remove, { filter: label })}
                className={`${chip} max-w-full border-accent bg-surface text-left hover:bg-rock-100`}
                onClick={() => {
                  // The button goes, so the focus moves on to what stays.
                  searchField.current?.focus({ preventScroll: true });
                  choose(clear);
                }}
              >
                <span className="min-w-0 break-words">{label}</span>
                <span aria-hidden="true">✕</span>
              </button>
            ))}
            <button
              type="button"
              className={`${textLink} min-h-9 cursor-pointer px-1`}
              onClick={() => {
                searchField.current?.focus({ preventScroll: true });
                setWanted({});
                setIsOwnPeriod(false);
                void search({});
              }}
            >
              {texts.reset}
            </button>
          </div>
        )}
        <Notice text={error} isError />
        <p role="status" className={hint}>
          {found.total === 0 && texts.noneFound}
          {found.total === 1 && texts.oneFound}
          {found.total > 1 && fill(texts.manyFound, { count: String(found.total) })}
        </p>
        {found.sums && found.total > 0 && <Sums sums={found.sums} direction={found.filters.direction} messages={m} />}
        {found.sums && found.total > 0 && (
          <PaymentChart
            sums={found.sums}
            all={newest.sums?.monthly ?? []}
            accounts={accounts}
            holders={holders}
            messages={m}
          />
        )}
        {found.payments.length > 0 && (
          <ul className={list}>
            {found.payments.map(
              ({
                id,
                day: paidOn,
                amount,
                text: bankText,
                category: paidFor,
                isCompanyExpense,
                account,
                statementId,
              }) => (
                <li key={id}>
                  <Link
                    href={paymentPath(account.id, statementId, id)}
                    prefetch={false}
                    className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-rock-900">{bankText}</span>{" "}
                      <span className="block break-words text-rock-600">
                        {formatDay(paidOn, m)} · {accountName(account, m)}{" "}
                        <span className="whitespace-nowrap">{accountDigits(account)}</span>
                      </span>{" "}
                      <span className="block break-words text-rock-600">
                        {paidFor ? m.categories[paidFor] : m.categoryForm.open}
                        {isCompanyExpense &&
                          ` · ${amount.startsWith("-") ? m.companyExpenses.expense : m.companyExpenses.repayment}`}
                      </span>
                    </span>{" "}
                    <Amount amount={amount} currency={account.currency} messages={m} />
                  </Link>
                </li>
              ),
            )}
          </ul>
        )}
        {found.total > found.payments.length && (
          <button type="button" className={secondaryButton} disabled={isBusy} onClick={() => void more()}>
            {texts.more}
          </button>
        )}
      </div>
    </div>
  );
}
