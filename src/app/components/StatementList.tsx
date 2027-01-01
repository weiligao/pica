"use client";

import Link from "next/link";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Absence, MissingRange } from "@/lib/import/missing";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { list } from "./styles";
import { send, useAction } from "./useAction";

interface Days {
  firstDay: string;
  lastDay: string;
}

/** An account's statements, newest first, the missing ones, and those that don't exist; `canUndo` for the owner. */
export function StatementList({
  accountId,
  statements,
  missing,
  absences,
  canUndo,
  messages: m,
}: {
  accountId: string;
  statements: (Days & { id: string; closing: string; document: { id: string; name: string; folder: string } })[];
  missing: MissingRange[];
  absences: (Absence & { id: string })[];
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
    ...statements.map((statement) => ({ lastDay: statement.lastDay, statement, text: "", absenceId: null })),
    ...missing.map(({ count, ...days }) => ({
      lastDay: days.lastDay,
      statement: null,
      text: fill(count === 1 ? texts.missing : texts.missingMany, {
        period: formatPeriod(days, m),
        count: String(count),
      }),
      absenceId: null,
    })),
    ...absences.map(({ id, firstDay, lastDay }) => ({
      // One without an end is the newest.
      lastDay: lastDay ?? "9999-12-31",
      statement: null,
      text:
        lastDay === null
          ? fill(texts.noMore, { date: formatDay(firstDay, m) })
          : fill(texts.absent, { period: formatPeriod({ firstDay, lastDay }, m) }),
      absenceId: id,
    })),
  ].sort((a, b) => b.lastDay.localeCompare(a.lastDay));

  return (
    <>
      {rows.length === 0 && <p className="text-sm text-rock-600">{texts.statementsEmpty}</p>}
      {rows.length > 0 && (
        <ul className={list}>
          {rows.map(({ statement, text, absenceId }) =>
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
              <li
                key={absenceId ?? text}
                className={`flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm ${absenceId ? "text-rock-600" : "text-alert"}`}
              >
                {text}
                {absenceId && canUndo && (
                  <RemoveButton
                    label={fill(texts.removeAbsence, { note: text })}
                    disabled={isBusy}
                    onClick={() =>
                      act(async () => {
                        await send("DELETE", `/api/absences/${absenceId}`);
                        return { text: texts.absenceRemoved };
                      })
                    }
                  />
                )}
              </li>
            ),
          )}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}
