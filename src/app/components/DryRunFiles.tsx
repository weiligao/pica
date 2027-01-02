import type { AccountType } from "@/lib/accounts";
import { accountLine, accountName } from "@/lib/account-text";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import type { FlagKind, OtherKind, PendingReason, StatementKind } from "@/lib/import/document";
import { OneDriveLink } from "./OneDriveLink";
import { hint, list } from "./styles";

interface TriedStatement {
  kind: StatementKind;
  bank: string;
  type: AccountType;
  lastDigits: string;
  currency: string;
  firstDay: string;
  lastDay: string;
  opening: string | null;
  closing: string;
}

interface TriedDocument {
  kind: OtherKind;
  title: string;
  sender: string;
}

/** A file of a dry run, as the report shows it. */
export interface TriedFile {
  id: string;
  name: string;
  problems: string[];
  isKnown: boolean;
  outcome:
    | {
        kind: "statement";
        statement: TriedStatement;
        count: number;
        /** Of the document's other accounts. */
        more?: { statement: TriedStatement; count: number }[];
      }
    | { kind: "trades"; trades: { document: TriedDocument }; count: number }
    | { kind: "other"; document: TriedDocument }
    | { kind: "aside"; reason: PendingReason; title: string | null }
    | null;
  judged: {
    status: "filed" | "duplicate" | "pending";
    name: string;
    folder: string;
    questions: FlagKind[];
    reason: PendingReason | null;
  } | null;
}

function What({ outcome, messages: m }: { outcome: NonNullable<TriedFile["outcome"]>; messages: Messages }) {
  const texts = m.dryRun;
  if (outcome.kind === "aside") {
    return outcome.title && <p>{fill(texts.seemsToBe, { title: outcome.title })}</p>;
  }
  if (outcome.kind === "other" || outcome.kind === "trades") {
    const { kind, title, sender } = outcome.kind === "other" ? outcome.document : outcome.trades.document;
    return (
      <>
        <p>{[m.documentKinds[kind], title, sender].join(" · ")}</p>
        {outcome.kind === "trades" && (
          <p>
            {fill(texts.trades, { count: String(outcome.count) })} · {texts.printed}
          </p>
        )}
      </>
    );
  }
  const { statement, count, more = [] } = outcome;
  return [{ statement, count }, ...more].map((each, i) => (
    <WhatStatement key={i} statement={each.statement} count={each.count} messages={m} />
  ));
}

function WhatStatement({
  statement,
  count,
  messages: m,
}: {
  statement: TriedStatement;
  count: number;
  messages: Messages;
}) {
  const texts = m.dryRun;
  const account = { ...statement, name: null, lastDigits: statement.lastDigits.slice(-4) };
  const amount = (value: string) => `${statement.currency} ${formatAmount(value, m)}`;
  const counted = { movements: texts.payments, holdings: texts.positions, value: null, loan: null }[statement.kind];
  return (
    <>
      <p>
        {accountName(account, m)} · {accountLine(account, m)}
      </p>
      <p>{statement.kind === "movements" ? formatPeriod(statement, m) : formatDay(statement.lastDay, m)}</p>
      <p>
        {statement.opening === null
          ? fill(texts.value, { amount: amount(statement.closing) })
          : fill(texts.balances, { opening: amount(statement.opening), closing: amount(statement.closing) })}
        {counted && ` · ${fill(counted, { count: String(count) })}`}
      </p>
      <p>{statement.kind === "value" ? texts.printed : texts.addsUp}</p>
    </>
  );
}

/** What Pica made of each file, and what a real import would do with it. */
export function DryRunFiles({ files, messages: m }: { files: TriedFile[]; messages: Messages }) {
  const texts = m.dryRun;
  return (
    <ul className={list}>
      {files.map(({ id, name, problems, isKnown, outcome, judged }) => (
        <li key={id} className="space-y-1 p-4 text-sm break-words text-rock-800">
          <h4 className="font-medium text-rock-900">{name}</h4>
          {outcome && <What outcome={outcome} messages={m} />}
          {isKnown && <p>{texts.known}</p>}
          {outcome && !isKnown && !judged && <p className="text-alert">{texts.failed}</p>}
          {judged?.status === "duplicate" && <p>{texts.duplicate}</p>}
          {judged?.reason && <p className="text-alert">{m.pendingReasons[judged.reason]}</p>}
          {judged?.questions.map((kind) => (
            <p key={kind}>{fill(texts.question, { question: texts.questions[kind] })}</p>
          ))}
          {problems.length > 0 && <p>{texts.readAgain}</p>}
          {judged?.status === "filed" && (
            <p className={hint}>{fill(texts.place, { name: judged.name, folder: judged.folder })}</p>
          )}
          <p>
            <OneDriveLink fileId={id} messages={m} />
          </p>
        </li>
      ))}
    </ul>
  );
}
