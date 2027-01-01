import type { Sum, TotalCurrency } from "@/lib/currency";
import { fill, type Messages } from "@/lib/i18n";
import { heading, list } from "./styles";
import { Total } from "./Total";

/** One way to split the assets: each part with its amount, its share in percent and a bar as long as the share. */
export function Shares({
  title,
  parts,
  currency,
  messages,
}: {
  title: string;
  parts: { key: string; name: string; hint?: string; converted: string; sums: Sum[]; share: number }[];
  currency: TotalCurrency;
  messages: Messages;
}) {
  return (
    <section className="space-y-3">
      <h2 className={heading}>{title}</h2>
      <ul className={list}>
        {parts.map(({ key, name, hint, converted, sums, share }) => (
          <li key={key} className="px-4 py-3">
            <div className="flex justify-between gap-3">
              <span className="min-w-0 break-words text-rock-900">
                {name}
                {hint && <span className="block text-sm text-rock-600">{hint}</span>}
              </span>
              <span className="shrink-0 text-right font-medium text-rock-900">
                <Total sums={sums} converted={converted} currency={currency} messages={messages} />
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3 text-sm text-rock-700">
              <span aria-hidden="true" className="h-2 flex-1 rounded-r bg-glacier-100">
                <span className="block h-full min-w-0.5 rounded-r bg-glacier-500" style={{ width: `${share}%` }} />
              </span>
              <span className="min-w-20 text-right tabular-nums">
                {share === 0 ? messages.assets.tinyShare : fill(messages.assets.share, { share: String(share) })}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
