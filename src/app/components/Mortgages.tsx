import type { Sum, TotalCurrency } from "@/lib/currency";
import type { Messages } from "@/lib/i18n";
import { Explained } from "./Explained";
import { list } from "./styles";
import { Total } from "./Total";

/** All mortgages together, apart from the total they don't count in. */
export function MortgagesLine({
  sums,
  converted,
  currency,
  messages,
}: {
  sums: Sum[];
  converted: string | null;
  currency: TotalCurrency;
  messages: Messages;
}) {
  return (
    <dl className={`${list} text-sm`}>
      <div className="flex justify-between gap-3 px-4 py-3 text-rock-800">
        <dt className="min-w-0">
          <Explained title={messages.loan.mortgages} closeLabel={messages.common.close}>
            <p>{messages.loan.notCounted}</p>
          </Explained>
        </dt>
        <dd className="text-right font-medium text-rock-900">
          <Total sums={sums} converted={converted} currency={currency} messages={messages} />
        </dd>
      </div>
    </dl>
  );
}
