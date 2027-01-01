import type { Sum, TotalCurrency } from "@/lib/currency";
import { fill, type Messages } from "@/lib/i18n";
import { Explained } from "./Explained";
import { heading, partColor } from "./styles";
import { Total } from "./Total";

/** One way to split the assets: a bar divided into its parts, and below each part with its share and amount. */
export function Shares({
  title,
  intro,
  parts,
  currency,
  messages,
}: {
  title: string;
  intro?: string;
  /** The largest first. With `sums`, the original amounts are shown too. */
  parts: { key: string; name: string; hint?: string; converted: string; sums?: Sum[]; share: number }[];
  currency: TotalCurrency;
  messages: Messages;
}) {
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        {intro ? (
          <Explained title={title} closeLabel={messages.common.close}>
            <p>{intro}</p>
          </Explained>
        ) : (
          title
        )}
      </h2>
      <div className="rounded-md border border-rock-200 bg-surface p-4">
        <div aria-hidden="true" className="mb-3 flex h-7 gap-0.5">
          {parts.map(({ key, share }, i) => (
            <span key={key} className={`min-w-1 basis-0 rounded-sm ${partColor(i)}`} style={{ flexGrow: share }} />
          ))}
        </div>
        <ul className="divide-y divide-rock-200">
          {parts.map(({ key, name, hint, converted, sums = [], share }, i) => (
            <li key={key} className="flex gap-3 py-2 text-rock-900 last:pb-0">
              <span aria-hidden="true" className={`mt-1.5 size-3 shrink-0 rounded-sm ${partColor(i)}`} />
              <span className="min-w-0 flex-1 break-words">
                {hint ? (
                  <Explained title={name} closeLabel={messages.common.close}>
                    <p>{hint}</p>
                  </Explained>
                ) : (
                  name
                )}
              </span>{" "}
              <span className="shrink-0 text-right font-semibold tabular-nums">
                {share === 0 ? messages.assets.tinyShare : fill(messages.assets.share, { share: String(share) })}
              </span>{" "}
              <span className="min-w-28 shrink-0 text-right">
                <Total sums={sums} converted={converted} currency={currency} messages={messages} />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
