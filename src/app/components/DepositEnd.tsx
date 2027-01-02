import { fill, formatDay, type Messages } from "@/lib/i18n";
import { primaryButton } from "./styles";

export interface SuggestedEnd {
  lastDay: string;
  payment: { day: string; text: string };
}

/** Asks whether a time deposit ends on the day that the payment to open it suggests. */
export function DepositEnd({
  accountId,
  end: { lastDay, payment },
  isBusy,
  onConfirm,
  messages: m,
}: {
  accountId: string;
  end: SuggestedEnd;
  isBusy: boolean;
  onConfirm: () => void;
  messages: Messages;
}) {
  const texts = m.timeDeposit;
  return (
    <div className="space-y-3 text-sm text-rock-800">
      <p id={`end-${accountId}`} className="break-words">
        {fill(texts.suggested, {
          opened: formatDay(payment.day, m),
          text: payment.text,
          day: formatDay(lastDay, m),
        })}
      </p>
      <button
        type="button"
        className={primaryButton}
        aria-describedby={`end-${accountId}`}
        disabled={isBusy}
        onClick={onConfirm}
      >
        {texts.confirm}
      </button>
    </div>
  );
}
