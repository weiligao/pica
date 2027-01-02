import Link from "next/link";
import { z } from "zod";
import { Disclosure } from "@/app/components/Disclosure";
import { heading, hint, list, secondaryButton, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { changeLine, type ChangeNames } from "@/lib/change-text";
import type { Change, ChangeEntry } from "@/lib/changes";
import { byHolder } from "@/lib/family";
import { fill, formatClock, formatDate, getMessages, type Messages } from "@/lib/i18n";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { changesFor } from "@/server/changes";

/** Of what was changed at once. The rest is behind a click. */
const SHOWN = 4;

const search = z.object({
  person: z.string().max(100).optional().catch(undefined),
  before: z.coerce.number().int().positive().optional().catch(undefined),
});

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).changes.title };
}

function ChangeText({ change, names, messages }: { change: Change; names: ChangeNames; messages: Messages }) {
  const { title, object, details } = changeLine(change, names, messages);
  return (
    <li className="break-words">
      <span className="block font-medium text-rock-900">{title}</span>{" "}
      {object && (
        <span className="block text-rock-700">
          {object.path ? (
            <Link href={object.path} prefetch={false} className={`${textLink} inline-flex min-h-6 items-center`}>
              {object.name}
            </Link>
          ) : (
            object.name
          )}
          {object.time && ` · ${object.time}`}
        </span>
      )}{" "}
      {details.map((detail) => (
        <span key={detail} className="block text-rock-600">
          {detail}
        </span>
      ))}
    </li>
  );
}

function Entry({ entry, names, messages }: { entry: ChangeEntry; names: ChangeNames; messages: Messages }) {
  const texts = messages.changes;
  const lines = entry.changes.map((change) => (
    <ChangeText key={JSON.stringify(change)} change={change} names={names} messages={messages} />
  ));
  return (
    <li className="space-y-2 px-4 py-3 text-sm">
      <p className="flex flex-wrap justify-between gap-x-3 text-rock-600">
        <span>{names.users.get(entry.userId)?.name ?? texts.formerMember}</span>{" "}
        <span className="tabular-nums">{formatClock(entry.at, messages)}</span>
      </p>
      <ul className="space-y-2">{lines.slice(0, SHOWN)}</ul>
      {lines.length > SHOWN && (
        <Disclosure title={fill(texts.more, { count: String(lines.length - SHOWN) })}>
          <ul className="space-y-2">{lines.slice(SHOWN)}</ul>
        </Disclosure>
      )}
    </li>
  );
}

export default async function ChangesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await pageLocale();
  const user = await requireUser();
  const messages = getMessages(locale);
  const texts = messages.changes;
  const { person, before } = search.parse(await searchParams);
  const { entries, names, older } = await changesFor(user.id, { person, before });
  const people = byHolder(
    (await family()).members.map((holder) => ({ holder })),
    user.id,
  ).flatMap(({ holder }) => holder ?? []);
  const days = Map.groupBy(entries, ({ at }) => formatDate(at, messages));
  const pathFor = (id?: string, last?: number) => {
    const query = new URLSearchParams({ ...(id && { person: id }), ...(last && { before: String(last) }) });
    return query.size > 0 ? `/changes?${query}` : "/changes";
  };
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} note={texts.note} current="changes">
      <div className="space-y-8">
        {people.length > 1 && (
          <nav aria-label={texts.person}>
            <ul className="flex flex-wrap gap-2">
              {[{ id: undefined, name: texts.everybody }, ...people].map(({ id, name }) => (
                <li key={id ?? ""}>
                  <Link
                    href={pathFor(id)}
                    prefetch={false}
                    aria-current={id === person ? "page" : undefined}
                    className="inline-flex min-h-9 items-center rounded-full border border-rock-300 bg-surface px-3 py-1 text-sm font-medium break-words text-rock-800 hover:bg-rock-100 aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-white"
                  >
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {entries.length === 0 && <p className={hint}>{texts.empty}</p>}
        {[...days].map(([day, some]) => (
          <section key={day} className="space-y-3">
            <h2 className={heading}>{day}</h2>
            <ul className={list}>
              {some.map((entry) => (
                <Entry key={entry.id} entry={entry} names={names} messages={messages} />
              ))}
            </ul>
          </section>
        ))}
        {older !== null && (
          <Link href={pathFor(person, older)} prefetch={false} className={secondaryButton}>
            {texts.older}
          </Link>
        )}
      </div>
    </SignedInPage>
  );
}
