"use client";

import { fill, type Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Marks a payment as a work expense, or money that came in as its repayment; or takes the mark away. */
export function CompanyExpenseForm({
  payment: { id, text, amount, isCompanyExpense },
  messages: m,
}: {
  payment: { id: string; text: string; amount: string; isCompanyExpense: boolean };
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.companyExpenses;
  const mark = amount.startsWith("-") ? texts.mark : texts.markRepayment;
  const label = isCompanyExpense ? texts.unmark : mark;
  return (
    <div className="mt-3 space-y-3">
      <button
        type="button"
        className={secondaryButton}
        aria-label={fill(texts.ofPayment, { action: label, text })}
        disabled={isBusy}
        onClick={() =>
          act(async () => {
            await send("PATCH", `/api/company-expenses/${id}`, { isCompanyExpense: !isCompanyExpense });
            return { text: isCompanyExpense ? texts.unmarked : texts.marked };
          })
        }
      >
        {label}
      </button>
      <Notice {...outcome} />
    </div>
  );
}
