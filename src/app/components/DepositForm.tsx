"use client";

import { useState, type FormEvent } from "react";
import { MAX_NAME_LENGTH } from "@/lib/accounts";
import { fill, type Messages } from "@/lib/i18n";
import { parseAmount } from "@/lib/properties";
import type { Deposit } from "@/lib/tenancies";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { dangerButton, field, fieldLabel, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** What is known of a tenancy's deposit. */
export function DepositForm({
  tenancyId,
  tenant,
  deposit,
  currency,
  today,
  messages: m,
}: {
  tenancyId: string;
  tenant: string;
  deposit: Deposit | null;
  currency: string;
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [typed, setTyped] = useState({
    agreed: deposit?.agreed ?? "",
    bank: deposit?.bank ?? "",
    isTenants: deposit?.isTenants ?? true,
    paidOn: deposit?.paidOn ?? "",
    returnedOn: deposit?.returnedOn ?? "",
    balance: deposit?.balance ?? "",
    balanceDay: deposit?.balanceDay ?? today,
  });
  const texts = m.tenancies;
  const path = `/api/tenancies/${tenancyId}/deposit`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const agreed = parseAmount(typed.agreed);
      const hasBalance = typed.balance.trim() !== "";
      const balance = hasBalance ? parseAmount(typed.balance) : null;
      if (agreed === null || agreed === "0.00" || (hasBalance && balance === null)) {
        return { text: texts.wrongDeposit, isError: true };
      }
      if (typed.returnedOn && (!typed.paidOn || typed.returnedOn < typed.paidOn)) {
        return { text: texts.wrongReturn, isError: true };
      }
      await send("POST", path, {
        agreed,
        bank: typed.bank,
        isTenants: typed.isTenants,
        paidOn: typed.paidOn || null,
        returnedOn: typed.returnedOn || null,
        balance,
        balanceDay: hasBalance ? typed.balanceDay : null,
      });
      return { text: m.properties.saved };
    });
  };
  const remove = () => {
    act(async () => {
      await send("DELETE", path);
      return { text: texts.removed };
    });
  };
  const input = (key: "agreed" | "bank" | "balance", label: string) => (
    <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
      <span className="block">{fill(label, { currency })}</span>
      <input
        className={field}
        value={typed[key]}
        onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
        inputMode={key === "bank" ? "text" : "decimal"}
        maxLength={key === "bank" ? MAX_NAME_LENGTH : 30}
        autoComplete="off"
        required={key === "agreed"}
      />
    </label>
  );
  const day = (key: "paidOn" | "returnedOn" | "balanceDay", label: string) => (
    <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
      <span className="block">{label}</span>
      <input
        type="date"
        className={field}
        value={typed[key]}
        max={today}
        onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
        required={key === "balanceDay" && typed.balance.trim() !== ""}
      />
    </label>
  );
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        {input("agreed", texts.agreedOf)}
        {input("bank", texts.bankOf)}
      </div>
      <label className="flex min-h-6 items-center gap-2 text-sm text-rock-900">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-accent"
          checked={typed.isTenants}
          onChange={(event) => setTyped({ ...typed, isTenants: event.target.checked })}
        />
        {texts.isTenants}
      </label>
      <div className="flex flex-wrap items-end gap-3">
        {day("paidOn", texts.paidOnOf)}
        {day("returnedOn", texts.returnedOnOf)}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {input("balance", texts.balanceOf)}
        {day("balanceDay", texts.balanceDay)}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={secondaryButton} disabled={isBusy}>
          {texts.saveDeposit}
        </button>
        {deposit && (
          <Confirm
            question={{
              ...texts.confirmRemoveDeposit,
              title: fill(texts.confirmRemoveDeposit.title, { name: tenant }),
            }}
            cancelLabel={m.common.cancel}
            onConfirm={remove}
            trigger={(ask) => (
              <button type="button" className={dangerButton} disabled={isBusy} onClick={ask}>
                {texts.removeDeposit}
              </button>
            )}
          />
        )}
      </div>
      <Notice {...outcome} />
    </form>
  );
}
