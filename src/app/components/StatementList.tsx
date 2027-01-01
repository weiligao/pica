"use client";

import Link from "next/link";
import { fill, formatAmount, formatPeriod, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { list } from "./styles";
import { send, useAction } from "./useAction";

interface Days {
  firstDay: string;
  lastDay: string;
}

/** An account's statements, newest first, and the missing ones in between; `canUndo` for the owner. */
export function StatementList({
  accountId,
  statements,
  missing,
  canUndo,
  messages: m,
}: {
  accountId: string;
  statements: (Days & { id: string; closing: string; document: { id: string; name: string; folder: string } })[];
  missing: Days[];
  canUndo: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.accounts;

  const undo = ({ document: { id, name, folder }, ...days }: (typeof statements)[number]) => {
    if (window.confirm(fill(texts.confirmUndo, { period: formatPeriod(days, m) }))) {
      act(async () => {
        await send("PATCH", `/api/documents/${id}`, { status: "undone" });
        return { text: fill(texts.undone, { name, folder }) };
      });
    }
  };
  const rows = [
    ...statements.map((statement) => ({ lastDay: statement.lastDay, statement, gap: null })),
    ...missing.map((gap) => ({ lastDay: gap.lastDay, statement: null, gap })),
  ].sort((a, b) => b.lastDay.localeCompare(a.lastDay));

  return (
    <>
      {rows.length === 0 && <p className="text-sm text-rock-600">{texts.statementsEmpty}</p>}
      {rows.length > 0 && (
        <ul className={list}>
          {rows.map(({ lastDay, statement, gap }) =>
            statement ? (
              <li key={statement.id} className="flex items-center gap-3 pr-4">
                <Link
                  href={localePath(m.locale, `/accounts/${accountId}/${statement.id}`)}
                  className="flex min-h-15 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 py-2 pl-4 text-sm text-rock-800 hover:bg-rock-100"
                >
                  <span>{formatPeriod(statement, m)}</span>{" "}
                  <span className="whitespace-nowrap tabular-nums">{formatAmount(statement.closing, m)}</span>
                </Link>
                {canUndo && (
                  <RemoveButton
                    label={fill(texts.undo, { period: formatPeriod(statement, m) })}
                    disabled={isBusy}
                    onClick={() => undo(statement)}
                  />
                )}
              </li>
            ) : (
              <li key={`gap-${lastDay}`} className="flex min-h-11 items-center px-4 py-2 text-sm text-alert">
                {fill(texts.missing, { period: formatPeriod(gap, m) })}
              </li>
            ),
          )}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}
