"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { accountDigits, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { typedFigure } from "@/lib/amortization";
import { ALERT_SIDES, type AlertSide } from "@/lib/balance-alerts";
import { fill, formatAmount, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Amount } from "./Amount";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { field, fieldLabel, hint, list, primaryButton, secondaryButton, textLink } from "./styles";
import { send, useAction } from "./useAction";

interface Alert {
  id: string;
  side: AlertSide;
  amount: string;
  account: {
    id: string;
    type: AccountType;
    lastDigits: string;
    currency: string;
    name: string | null;
    balance: string | null;
    balanceDay: string | null;
  };
}

const limitOf = ({ side, amount, account }: Alert, m: Messages) =>
  fill(m.balanceAlerts.limits[side], { amount: `${account.currency} ${formatAmount(amount, m)}` });
const nameOf = ({ account }: Alert, m: Messages) => `${accountName(account, m)} ${accountDigits(account)}`.trim();

/** The accounts whose balance is past a limit, until somebody says that it is in order. */
export function ReachedAlerts({ alerts, messages: m }: { alerts: Alert[]; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.balanceAlerts;
  return (
    <>
      {alerts.length === 0 && <p className={hint}>{texts.noneReached}</p>}
      {alerts.length > 0 && (
        <ul className={list}>
          {alerts.map((alert) => {
            const { id, account } = alert;
            const key = `alert-${id}`;
            return (
              <li key={id} className="space-y-3 p-4 text-sm text-rock-800">
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <h3 id={key} className="min-w-0 font-medium break-words text-rock-900">
                      {nameOf(alert, m)}
                    </h3>
                    <Amount amount={account.balance ?? ""} currency={account.currency} messages={m} />
                  </div>
                  <p className="text-rock-600">{formatDay(account.balanceDay ?? "", m)}</p>
                  <p>{limitOf(alert, m)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button
                    type="button"
                    className={secondaryButton}
                    aria-describedby={key}
                    disabled={isBusy}
                    onClick={() =>
                      act(async () => {
                        await send("PATCH", `/api/balance-alerts/${id}`, { seenDay: account.balanceDay });
                        return { text: texts.inOrderSaved };
                      })
                    }
                  >
                    {m.check.inOrder}
                  </button>
                  <Link
                    href={localePath(m.locale, `/accounts/${account.id}`)}
                    prefetch={false}
                    aria-describedby={key}
                    className={`${textLink} inline-flex min-h-6 items-center`}
                  >
                    {m.check.toAccount}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}

/** An amount as people type it, also below zero. Null if it isn't one. */
function typedBalance(typed: string): string | null {
  const [, minus = "", rest = ""] = /^\s*([-−–]?)(.*)$/.exec(typed) ?? [];
  const figure = typedFigure(rest, 2);
  return figure && `${minus && "-"}${figure}`;
}

/** Every alert the family set, and a form for a new one. */
export function BalanceAlerts({
  alerts,
  accounts,
  messages: m,
}: {
  alerts: Alert[];
  accounts: { id: string; name: string; currency: string }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [isOpen, setIsOpen] = useState(false);
  const empty = { accountId: accounts[0]?.id ?? "", side: ALERT_SIDES[0] as AlertSide, amount: "" };
  const [wanted, setWanted] = useState(empty);
  const formId = useId();
  const texts = m.balanceAlerts;
  const currency = accounts.find(({ id }) => id === wanted.accountId)?.currency ?? "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const amount = typedBalance(wanted.amount);
      if (amount === null) {
        return { text: texts.notAnAmount, isError: true };
      }
      await send("POST", "/api/balance-alerts", { ...wanted, amount });
      setIsOpen(false);
      setWanted(empty);
      return { text: texts.saved };
    });
  };
  return (
    <>
      {alerts.length === 0 && <p className={hint}>{texts.empty}</p>}
      {alerts.length > 0 && (
        <ul className={list}>
          {alerts.map((alert) => (
            <li key={alert.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-900">
              <span className="min-w-0 py-1 break-words">
                <span className="block font-medium">{nameOf(alert, m)}</span>{" "}
                <span className="block text-rock-600">{limitOf(alert, m)}</span>
              </span>
              <RemoveButton
                label={fill(texts.remove, { account: nameOf(alert, m), limit: limitOf(alert, m) })}
                disabled={isBusy}
                onClick={() =>
                  act(async () => {
                    await send("DELETE", `/api/balance-alerts/${alert.id}`);
                    return { text: texts.removed };
                  })
                }
              />
            </li>
          ))}
        </ul>
      )}
      {accounts.length > 0 && (
        <button
          type="button"
          className={secondaryButton}
          aria-expanded={isOpen}
          aria-controls={isOpen ? formId : undefined}
          onClick={() => setIsOpen(!isOpen)}
        >
          {texts.add}
        </button>
      )}
      {isOpen && (
        <form id={formId} onSubmit={submit} className="space-y-4 rounded-md border border-rock-200 bg-surface p-4">
          <label className={fieldLabel}>
            <span className="block">{texts.account}</span>
            <Select
              value={wanted.accountId}
              onChange={(event) => setWanted({ ...wanted, accountId: event.target.value })}
            >
              {accounts.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          <label className={fieldLabel}>
            <span className="block">{texts.when}</span>
            <Select
              value={wanted.side}
              onChange={(event) => setWanted({ ...wanted, side: event.target.value as AlertSide })}
            >
              {ALERT_SIDES.map((side) => (
                <option key={side} value={side}>
                  {texts.sides[side]}
                </option>
              ))}
            </Select>
          </label>
          <label className={fieldLabel}>
            <span className="block">{fill(texts.amount, { currency })}</span>
            <input
              className={`${field} sm:max-w-xs`}
              autoComplete="off"
              maxLength={20}
              required
              value={wanted.amount}
              onChange={(event) => setWanted({ ...wanted, amount: event.target.value })}
            />
          </label>
          <button type="submit" className={primaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      )}
      <Notice {...outcome} />
    </>
  );
}
