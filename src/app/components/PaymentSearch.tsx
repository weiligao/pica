"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { accountName } from "@/lib/account-text";
import { CATEGORIES } from "@/lib/categories";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import {
  MAX_SEARCH_LENGTH,
  OPEN_CATEGORY,
  type FoundPayments,
  type PaymentFilters,
  type PaymentPlace,
  type PaymentSums,
} from "@/lib/payments";
import { Amount } from "./Amount";
import { Notice } from "./Notice";
import { field, hint, list, primaryButton, secondaryButton, textLink } from "./styles";
import { Total } from "./Total";
import { send } from "./useAction";

interface Choice {
  id: string;
  name: string;
}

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

const chip =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium text-rock-800";

/** One choice, or several. None is marked if something else is set, such as a day for a year. */
function Chips({
  name,
  label,
  all,
  choices,
  values,
  isMultiple = false,
  few = choices.map(({ id }) => id),
  messages: m,
  onChoose,
}: {
  name: string;
  label: string;
  /** For no filter. */
  all: string;
  choices: Choice[];
  /** Those chosen, or `[""]` for all. */
  values: string[];
  isMultiple?: boolean;
  /** Those a narrow screen shows, with what is chosen, until somebody asks for the rest. Left out: all. */
  few?: string[];
  messages: Messages;
  onChoose: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  /** They stay in sight, as the focus is on them. */
  const [touched, setTouched] = useState<string[]>([]);
  const hidden = choices.map(({ id }) => id).filter((id) => ![...few, ...values, ...touched].includes(id));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-medium text-rock-900">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {[{ id: "", name: all }, ...choices].map(({ id, name: shown }) => (
          <label
            key={id}
            className={`${chip} border-rock-300 bg-surface hover:bg-rock-100 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600 ${!isOpen && hidden.includes(id) ? "max-sm:hidden" : ""}`}
          >
            <input
              type={isMultiple ? "checkbox" : "radio"}
              name={name}
              value={id}
              checked={values.includes(id)}
              onChange={() => {
                setTouched([...touched, id]);
                onChoose(id);
              }}
              className="sr-only"
            />
            <span className="min-w-0 break-words">{shown}</span>
          </label>
        ))}
        {hidden.length > 0 && (
          <button
            type="button"
            aria-expanded={isOpen}
            className={`${textLink} min-h-9 cursor-pointer px-1 sm:hidden`}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? m.payments.fewer : fill(m.payments.others, { count: String(hidden.length) })}
          </button>
        )}
      </div>
    </fieldset>
  );
}

/** What the payments found add up to, also those not shown yet. With one direction, only that one. */
function Sums({
  sums: { currency, in: moneyIn, out: moneyOut, both, leftOut },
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
      {needsRates && (
        <p className={hint}>{both.converted === null ? m.home.notConverted : fill(texts.converted, { currency })}</p>
      )}
    </div>
  );
}

/** With one more choice, or without it if it was there. None is left out of the filters. */
const toggled = <Id extends string>(chosen: Id[] | undefined, id: Id): Id[] | undefined => {
  const next = chosen?.includes(id) ? chosen.filter((each) => each !== id) : [...(chosen ?? []), id];
  return next.length > 0 ? next : undefined;
};

const MAX_YEARS = 5;
const FEW_ACCOUNTS = 4;
const NO_YEAR = { firstDay: undefined, lastDay: undefined };
const daysOf = (year: string) => ({ firstDay: `${year}-01-01`, lastDay: `${year}-12-31` });

/** All payments, some at a time, with a search and filters. Choosing a filter searches at once. */
export function PaymentSearch({
  newest,
  accounts,
  holders,
  years,
  commonCategories,
  messages: m,
}: {
  /** Without any filter. */
  newest: FoundPayments;
  accounts: Choice[];
  holders: Choice[];
  /** Those with payments, newest first. */
  years: string[];
  /** With the most payments. */
  commonCategories: string[];
  messages: Messages;
}) {
  const texts = m.payments;
  /** As chosen and typed; `found.filters` are those of the payments shown. */
  const [wanted, setWanted] = useState<PaymentFilters>({});
  const [found, setFound] = useState<FoundPayments & { filters: PaymentFilters }>({ ...newest, filters: {} });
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
        window.history.replaceState({ ...window.history.state, [KEPT]: filters }, "");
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
    const kept = keptFilters();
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
  const categories: { id: NonNullable<PaymentFilters["categories"]>[number]; name: string }[] = [
    { id: OPEN_CATEGORY, name: m.categoryForm.open },
    ...CATEGORIES.map((id) => ({ id, name: m.categories[id] })),
  ];
  const directions: { id: "in" | "out"; name: string }[] = [
    { id: "in", name: texts.moneyIn },
    { id: "out", name: texts.moneyOut },
  ];
  const year = years.find((each) => firstDay === daysOf(each).firstDay && lastDay === daysOf(each).lastDay);
  const nameOf = (choices: Choice[], id: string) => choices.find((each) => each.id === id)?.name ?? id;
  const active: { label: string; clear: PaymentFilters }[] = [
    // The text only counts once it is searched for.
    ...(found.filters.text ? [{ label: `«${found.filters.text}»`, clear: { text: undefined } }] : []),
    ...(people ?? []).map((id) => ({ label: nameOf(holders, id), clear: { holders: toggled(people, id) } })),
    ...(direction ? [{ label: nameOf(directions, direction), clear: { direction: undefined } }] : []),
    ...(year ? [{ label: year, clear: NO_YEAR }] : []),
    ...(firstDay && !year
      ? [{ label: fill(texts.since, { date: formatDay(firstDay, m) }), clear: { firstDay: undefined } }]
      : []),
    ...(lastDay && !year
      ? [{ label: fill(texts.until, { date: formatDay(lastDay, m) }), clear: { lastDay: undefined } }]
      : []),
    ...(kinds ?? []).map((id) => ({ label: nameOf(categories, id), clear: { categories: toggled(kinds, id) } })),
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
        <Labeled id="text" label={texts.search}>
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
              aria-describedby="text-hint"
            />
            <button type="submit" className={primaryButton}>
              {texts.submit}
            </button>
          </div>
          <p id="text-hint" className={hint}>
            {texts.searchHint}
          </p>
        </Labeled>
        <details className="rounded-md border border-rock-200 bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-rock-900 hover:bg-rock-100">
            {texts.filters}
          </summary>
          <div className="space-y-4 px-4 pt-1 pb-4">
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              {holders.length > 1 && (
                <Chips
                  messages={m}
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
                messages={m}
                name="direction"
                label={texts.direction}
                all={texts.bothDirections}
                choices={directions}
                values={[direction ?? ""]}
                onChoose={(id) => choose({ direction: directions.find((each) => each.id === id)?.id })}
              />
              {years.length > 1 && (
                <Chips
                  messages={m}
                  name="year"
                  label={texts.year}
                  all={texts.allYears}
                  choices={years.slice(0, MAX_YEARS).map((each) => ({ id: each, name: each }))}
                  values={firstDay || lastDay ? [year ?? "none"] : [""]}
                  onChoose={(id) => choose(id === "" ? NO_YEAR : daysOf(id))}
                />
              )}
            </div>
            <Chips
              messages={m}
              isMultiple
              name="category"
              label={texts.category}
              all={texts.allCategories}
              choices={categories}
              few={commonCategories}
              values={kinds ?? [""]}
              onChoose={(id) => {
                const kind = categories.find((each) => each.id === id);
                choose({ categories: kind && toggled(kinds, kind.id) });
              }}
            />
            <Chips
              messages={m}
              isMultiple
              name="account"
              label={texts.account}
              all={texts.allAccounts}
              choices={accounts}
              few={accounts.slice(0, FEW_ACCOUNTS).map(({ id }) => id)}
              values={accountIds ?? [""]}
              onChoose={(id) => choose({ accountIds: id ? toggled(accountIds, id) : undefined })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {day("firstDay", texts.firstDay)}
              {day("lastDay", texts.lastDay)}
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
        {found.payments.length > 0 && (
          <ul className={list}>
            {found.payments.map(
              ({ id, day: paidOn, amount, text: bankText, category: paidFor, account, statementId }) => (
                <li key={id}>
                  <Link
                    href={localePath(m.locale, `/accounts/${account.id}/${statementId}`)}
                    prefetch={false}
                    className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-rock-900">{bankText}</span>{" "}
                      <span className="block break-words text-rock-600">
                        {formatDay(paidOn, m)} · {accountName(account, m)}{" "}
                        <span className="whitespace-nowrap">·· {account.lastDigits}</span>
                      </span>{" "}
                      <span className="block break-words text-rock-600">
                        {paidFor ? m.categories[paidFor] : m.categoryForm.open}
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
