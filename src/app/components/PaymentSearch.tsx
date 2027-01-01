"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { accountName } from "@/lib/account-text";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { MAX_SEARCH_LENGTH, type FoundPayments, type PaymentFilters, type PaymentPlace } from "@/lib/payments";
import { Amount } from "./Amount";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { field, hint, list, primaryButton, secondaryButton } from "./styles";
import { send } from "./useAction";

interface Choice {
  id: string;
  name: string;
}

/** Under this key, the browser keeps the filters with the page's place in its history: for the way back, and never sent. */
const KEPT = "paymentFilters";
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

/** All payments, some at a time, with a search and filters. */
export function PaymentSearch({
  newest,
  accounts,
  holders,
  messages: m,
}: {
  /** Without any filter. */
  newest: FoundPayments;
  accounts: Choice[];
  holders: Choice[];
  messages: Messages;
}) {
  const texts = m.payments;
  /** As typed; `found.filters` are those of the payments shown. */
  const [wanted, setWanted] = useState<PaymentFilters>({});
  const [found, setFound] = useState<FoundPayments & { filters: PaymentFilters }>({ ...newest, filters: {} });
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(step: () => Promise<void>) {
    setIsBusy(true);
    setError(null);
    await step().catch((reason: unknown) =>
      setError(reason instanceof Error && reason.message === "429" ? m.auth.tooMany : m.auth.failed),
    );
    setIsBusy(false);
  }
  const search = (filters: PaymentFilters) =>
    load(async () => {
      setFound({ ...(await find(filters)), filters });
      window.history.replaceState({ ...window.history.state, [KEPT]: filters }, "");
    });
  const more = () =>
    load(async () => {
      const last = found.payments.at(-1);
      const next = await find(
        found.filters,
        last && { day: last.day, statementId: last.statementId, position: last.position },
      );
      setFound({ ...next, filters: found.filters, payments: [...found.payments, ...next.payments] });
    });

  useEffect(() => {
    const kept = keptFilters();
    if (Object.keys(kept).length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows them, so not while rendering.
      setWanted(kept);
      void search(kept);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on coming back to the page.
  }, []);

  /** An empty field is no filter. */
  const set = (name: keyof PaymentFilters, value: string) =>
    setWanted(({ [name]: _, ...others }) => (value === "" ? others : { ...others, [name]: value }));
  const { text = "", ...inDetails } = wanted;
  const filterCount = Object.keys(inDetails).length;
  const hasFilters = Object.keys({ ...wanted, ...found.filters }).length > 0;

  const choice = (name: "accountId" | "holder" | "direction", label: string, all: string, choices: Choice[]) => (
    <Labeled id={name} label={label}>
      <Select id={name} value={wanted[name] ?? ""} onChange={(event) => set(name, event.target.value)}>
        <option value="">{all}</option>
        {choices.map(({ id, name: shown }) => (
          <option key={id} value={id}>
            {shown}
          </option>
        ))}
      </Select>
    </Labeled>
  );
  const day = (name: "firstDay" | "lastDay", label: string) => (
    <Labeled id={name} label={label}>
      <input
        id={name}
        type="date"
        className={field}
        value={wanted[name] ?? ""}
        onChange={(event) => set(name, event.target.value)}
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
          <input
            id="text"
            type="search"
            className={field}
            value={text}
            onChange={(event) => set("text", event.target.value)}
            maxLength={MAX_SEARCH_LENGTH}
            autoComplete="off"
            aria-describedby="text-hint"
          />
          <p id="text-hint" className={hint}>
            {texts.searchHint}
          </p>
        </Labeled>
        <details className="rounded-md border border-rock-200 bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-rock-900 hover:bg-rock-100">
            {filterCount === 0 ? texts.filters : fill(texts.filtersSet, { count: String(filterCount) })}
          </summary>
          <div className="grid gap-4 px-4 pt-1 pb-4 sm:grid-cols-2">
            {choice("accountId", texts.account, texts.allAccounts, accounts)}
            {choice("holder", texts.holder, texts.allHolders, holders)}
            {day("firstDay", texts.firstDay)}
            {day("lastDay", texts.lastDay)}
            {choice("direction", texts.direction, texts.bothDirections, [
              { id: "in", name: texts.moneyIn },
              { id: "out", name: texts.moneyOut },
            ])}
          </div>
        </details>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryButton} disabled={isBusy}>
            {texts.submit}
          </button>
          {hasFilters && (
            <button
              type="button"
              className={secondaryButton}
              disabled={isBusy}
              onClick={() => {
                setWanted({});
                void search({});
              }}
            >
              {texts.reset}
            </button>
          )}
        </div>
      </form>
      <div className="space-y-3">
        <Notice text={error} isError />
        <p role="status" className={hint}>
          {found.total === 0 && texts.noneFound}
          {found.total === 1 && texts.oneFound}
          {found.total > 1 && fill(texts.manyFound, { count: String(found.total) })}
        </p>
        {found.payments.length > 0 && (
          <ul className={list}>
            {found.payments.map(({ id, day: paidOn, amount, text: bankText, account, statementId }) => (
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
                    </span>
                  </span>{" "}
                  <Amount amount={amount} currency={account.currency} messages={m} />
                </Link>
              </li>
            ))}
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
