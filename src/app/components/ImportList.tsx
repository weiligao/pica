import Link from "next/link";
import type { ChangeNames } from "@/lib/change-text";
import { fill, formatClock, formatTime, type Messages } from "@/lib/i18n";
import { importLines } from "@/lib/import-log-text";
import { stateOf, summaryOf, type ImportEntry } from "@/lib/import-log";
import { Disclosure } from "./Disclosure";
import { textLink } from "./styles";

/** The rest is behind a click. Those that need somebody are always shown. */
const SHOWN = 3;

interface Shown {
  names: ChangeNames;
  messages: Messages;
  hasDay: boolean;
}

function Imported({ entry, names, messages, hasDay }: Shown & { entry: ImportEntry }) {
  const { reason } = entry.document;
  return (
    <li className="space-y-1 py-2 break-words">
      <p className="flex flex-wrap justify-between gap-x-3 text-rock-600">
        <span className="font-medium text-rock-900">{messages.log.states[stateOf(entry)]}</span>{" "}
        <span className="tabular-nums">{(hasDay ? formatTime : formatClock)(entry.at, messages)}</span>
      </p>
      <p>
        <Link
          href={`/documents/${entry.document.id}`}
          prefetch={false}
          className={`${textLink} inline-flex min-h-6 items-center`}
        >
          {entry.document.name}
        </Link>
      </p>
      {stateOf(entry) === "pending" && reason && <p className="text-rock-700">{messages.pendingReasons[reason]}</p>}
      <ul className="text-rock-600">
        {importLines(entry, names, messages).map(({ text, path }, i) => (
          <li key={i}>
            {path ? (
              <Link href={path} prefetch={false} className={`${textLink} inline-flex min-h-6 items-center`}>
                {text}
              </Link>
            ) : (
              text
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

/** What was imported on a day or for an account: how it went at the top, then each document. */
export function ImportList({ entries, ...shown }: Shown & { entries: ImportEntry[] }) {
  const { log: texts, changes } = shown.messages;
  const { counts, urgent, others } = summaryOf(entries);
  const isShort = others.length <= SHOWN;
  const items = (some: ImportEntry[]) => (
    <ul className="divide-y divide-rock-200">
      {some.map((entry) => (
        <Imported key={entry.id} entry={entry} {...shown} />
      ))}
    </ul>
  );
  return (
    <div className="text-sm">
      {entries.length > 1 && (
        <div
          // Lighter below an account's name, which ranks above it.
          className={`space-y-1 border-b border-rock-200 px-4 py-3 ${shown.hasDay ? "bg-glacier-50" : "bg-glacier-100"}`}
        >
          <p className="font-semibold text-rock-900">{fill(texts.imports, { count: String(entries.length) })}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-rock-800">
            {counts.map(({ state, count }) => (
              <li key={state}>{fill(texts.stateCount, { state: texts.states[state], count: String(count) })}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2 px-4 py-3">
        {(urgent.length > 0 || isShort) && items(isShort ? [...urgent, ...others] : urgent)}
        {!isShort && (
          <Disclosure title={fill(changes.more, { count: String(others.length) })}>{items(others)}</Disclosure>
        )}
      </div>
    </div>
  );
}
