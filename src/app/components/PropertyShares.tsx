"use client";

import { useState, type FormEvent } from "react";
import { fill, formatDay, formatFigure, type Messages } from "@/lib/i18n";
import { percentOf } from "@/lib/loans";
import type { OwnedShare } from "@/lib/properties";
import { Confirm } from "./Confirm";
import { Disclosure } from "./Disclosure";
import { Notice } from "./Notice";
import type { KnownPeople } from "./PersonSelect";
import { RemoveButton } from "./RemoveButton";
import { rowsOf, ShareFields, sharesOf } from "./ShareFields";
import { field, fieldLabel, hint, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Changes who owns a property from a day on. If that has changed before, each time is listed, newest first. */
export function PropertyShares({
  id,
  shares,
  people,
  today,
  messages: m,
}: {
  id: string;
  shares: { firstDay: string; shares: OwnedShare[] }[];
  people: KnownPeople;
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [current] = shares;
  const [firstDay, setFirstDay] = useState(current?.firstDay ?? today);
  const [rows, setRows] = useState(() => rowsOf(current?.shares ?? [], people));
  const texts = m.properties;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const chosen = sharesOf(rows, m);
      if ("problem" in chosen) {
        return { text: chosen.problem, isError: true };
      }
      await send("POST", `/api/properties/${id}/shares`, { firstDay, shares: chosen.shares });
      return { text: texts.saved };
    });
  };
  const remove = (which: string) => {
    act(async () => {
      await send("DELETE", `/api/properties/${id}/shares`, { firstDay: which });
      return { text: texts.sharesRemoved };
    });
  };

  return (
    <>
      {shares.length > 1 && (
        <Disclosure title={texts.earlierShares}>
          <ul className="divide-y divide-rock-200 text-sm text-rock-800">
            {shares.map((each) => {
              const day = formatDay(each.firstDay, m);
              return (
                <li key={each.firstDay} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 break-words">
                    <span className="block text-rock-900">{fill(texts.sharesSince, { day })}</span>{" "}
                    <span className="block text-rock-600">
                      {each.shares
                        .map(
                          (share) =>
                            `${share.owner.name ?? texts.ownerOpen} ${fill(texts.percent, { share: formatFigure(percentOf(share), m) })}`,
                        )
                        .join(", ")}
                    </span>
                  </span>
                  <Confirm
                    question={{ ...texts.confirmRemoveShares, title: fill(texts.confirmRemoveShares.title, { day }) }}
                    cancelLabel={m.common.cancel}
                    onConfirm={() => remove(each.firstDay)}
                    trigger={(ask) => (
                      <RemoveButton label={fill(texts.removeShares, { day })} disabled={isBusy} onClick={ask} />
                    )}
                  />
                </li>
              );
            })}
          </ul>
        </Disclosure>
      )}
      <Disclosure title={texts.changeShares}>
        <form onSubmit={submit} className="space-y-4">
          <p className={hint}>{texts.changeSharesHint}</p>
          <label className={fieldLabel}>
            <span className="block">{texts.sharesFrom}</span>
            <input
              type="date"
              className={field}
              value={firstDay}
              max={today}
              onChange={(event) => setFirstDay(event.target.value)}
              required
            />
          </label>
          <ShareFields rows={rows} people={people} isBusy={isBusy} messages={m} onChange={setRows} />
          <button type="submit" className={secondaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      </Disclosure>
      <Notice {...outcome} />
    </>
  );
}
