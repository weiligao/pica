import Link from "next/link";
import type { ReactNode } from "react";
import { Explained } from "@/app/components/Explained";
import { heading, list, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { accountDigits, accountName } from "@/lib/account-text";
import { inGroups } from "@/lib/deadlines";
import { formatAmount, formatDay, getMessages, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { swissToday } from "@/lib/properties";
import { requireUser } from "@/server/auth/page";
import { deadlinesFor } from "@/server/deadlines";

type Found = Awaited<ReturnType<typeof deadlinesFor>>[number];

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).deadlines.title };
}

function DeadlineRow({ found, messages }: { found: Found; messages: Messages }) {
  const { kind, day, account, statementId, amount } = found;
  const texts = messages.deadlines;
  const path = `/accounts/${account.id}${statementId ? `/${statementId}` : ""}`;
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-900">
      <span className="min-w-0">
        <span className="block font-medium">
          <Explained title={texts.kinds[kind]} closeLabel={messages.common.close}>
            <p>{texts.hints[kind]}</p>
          </Explained>
        </span>{" "}
        <span className="block break-words text-rock-600">
          {account.holder && `${account.holder.name}${kind === "pillar_3a" ? "" : " · "}`}
          {/* It can be paid into any Säule 3a. */}
          {kind !== "pillar_3a" && (
            <Link
              href={localePath(messages.locale, path)}
              prefetch={false}
              className={`${textLink} inline-flex min-h-6 items-center`}
            >
              {`${accountName(account, messages)} ${accountDigits(account)}`.trim()}
            </Link>
          )}
        </span>
      </span>{" "}
      <span className="shrink-0 text-right tabular-nums">
        <span className="block font-medium">{formatDay(day, messages)}</span>{" "}
        {amount && (
          <span className="block text-rock-600">{`${account.currency} ${formatAmount(amount, messages)}`}</span>
        )}
      </span>
    </li>
  );
}

function Group({ title, all, messages }: { title: ReactNode; all: Found[]; messages: Messages }) {
  return (
    all.length > 0 && (
      <section className="space-y-3">
        <h2 className={heading}>{title}</h2>
        <ul className={list}>
          {all.map((found) => (
            <DeadlineRow key={`${found.kind} ${found.account.id} ${found.day}`} found={found} messages={messages} />
          ))}
        </ul>
      </section>
    )
  );
}

export default async function DeadlinesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.deadlines;
  const today = swissToday();
  const all = await deadlinesFor(user.id, today);
  const { soon, later, planned } = inGroups(all, today);
  const explained = (title: string, text: string) => (
    <Explained title={title} closeLabel={messages.common.close}>
      <p>{text}</p>
    </Explained>
  );
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} current="deadlines">
      {all.length === 0 && <p className="text-rock-700">{texts.empty}</p>}
      <div className="space-y-8">
        <Group title={explained(texts.soon, texts.soonHint)} all={soon} messages={messages} />
        <Group title={texts.later} all={later} messages={messages} />
        <Group title={explained(texts.planned, texts.plannedHint)} all={planned} messages={messages} />
      </div>
    </SignedInPage>
  );
}
