import Link from "next/link";
import { z } from "zod";
import { Disclosure } from "@/app/components/Disclosure";
import { ImportList } from "@/app/components/ImportList";
import { heading, hint, list, secondaryButton, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { inGroups, type ChangeGroup } from "@/lib/change-groups";
import { changeLine, type ChangeNames } from "@/lib/change-text";
import type { Change, ChangeEntry } from "@/lib/changes";
import { byHolder } from "@/lib/family";
import { fill, formatClock, formatDate, formatTime, getMessages, type Messages } from "@/lib/i18n";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { logFor } from "@/server/log";

const GROUPINGS = ["day", "account"] as const;

/** Of what was changed at once. The rest is behind a click. */
const SHOWN = 4;

const search = z.object({
  /** A person, or the import. */
  by: z.string().max(100).optional().catch(undefined),
  group: z.enum(GROUPINGS).catch("day"),
  before: z.iso.datetime().optional().catch(undefined),
});

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).log.title };
}

interface Shown {
  names: ChangeNames;
  messages: Messages;
  /** What the group is about, which its changes don't repeat. */
  about?: string;
}

function ChangeText({ change, names, messages, about }: Shown & { change: Change }) {
  const { title, object, details } = changeLine(change, names, messages);
  const isSaid = object !== null && about !== undefined && (object.path ?? object.name) === about;
  return (
    <li className="break-words">
      <span className="block font-medium text-rock-900">{title}</span>{" "}
      {object && isSaid && object.time && <span className="block text-rock-700">{object.time}</span>}
      {object && !isSaid && (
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

function Entry({ entry, hasDay = false, ...shown }: Shown & { entry: ChangeEntry; hasDay?: boolean }) {
  const { names, messages } = shown;
  const texts = messages.changes;
  const lines = entry.changes.map((change) => <ChangeText key={JSON.stringify(change)} change={change} {...shown} />);
  return (
    <li className="space-y-2 px-4 py-3 text-sm">
      <p className="flex flex-wrap justify-between gap-x-3 text-rock-600">
        <span>{names.users.get(entry.userId)?.name ?? texts.formerMember}</span>{" "}
        <span className="tabular-nums">{(hasDay ? formatTime : formatClock)(entry.at, messages)}</span>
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

function ChangeGroupList({ group, ...shown }: Omit<Shown, "about"> & { group: ChangeGroup; hasDay: boolean }) {
  const { title, path, about, changes, imports } = group;
  return (
    <div>
      {title !== null && (
        <h3 className="border-b border-rock-200 bg-rock-100 px-4 py-1.5 text-sm font-semibold break-words text-rock-800">
          {path ? (
            <Link href={path} prefetch={false} className="underline underline-offset-2 hover:text-rock-900">
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
      )}
      <div className="divide-y divide-rock-200">
        {imports.length > 0 && <ImportList entries={imports} {...shown} />}
        {changes.length > 0 && (
          <ul className="divide-y divide-rock-200">
            {changes.map((entry) => (
              <Entry key={entry.id} entry={entry} about={about} {...shown} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Links that say what is shown, one of them chosen. */
function Choices({ label, choices }: { label: string; choices: { name: string; path: string; isChosen: boolean }[] }) {
  return (
    <nav aria-label={label} className="space-y-1">
      <p aria-hidden className="text-sm font-medium text-rock-900">
        {label}
      </p>
      <ul className="flex flex-wrap gap-2">
        {choices.map(({ name, path, isChosen }) => (
          <li key={path}>
            <Link
              href={path}
              prefetch={false}
              aria-current={isChosen ? "page" : undefined}
              className="inline-flex min-h-9 items-center rounded-full border border-rock-300 bg-surface px-3 py-1 text-sm font-medium break-words text-rock-800 hover:bg-rock-100 aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-white"
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default async function LogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await pageLocale();
  const user = await requireUser();
  const messages = getMessages(locale);
  const texts = messages.log;
  const { by, group, before } = search.parse(await searchParams);
  const { changes, imports, names, older } = await logFor(user.id, { by, before });
  const people = byHolder(
    (await family()).members.map((holder) => ({ holder })),
    user.id,
  ).flatMap(({ holder }) => holder ?? []);
  const pathFor = (choice: { by?: string; group: string; before?: string }) => {
    const query = new URLSearchParams({
      ...(choice.by && { by: choice.by }),
      ...(choice.group !== "day" && { group: choice.group }),
      ...(choice.before && { before: choice.before }),
    });
    return query.size > 0 ? `/log?${query}` : "/log";
  };
  const dayOf = ({ at }: { at: Date }) => formatDate(at, messages);
  const days = new Set([...changes, ...imports].toSorted((a, b) => b.at.getTime() - a.at.getTime()).map(dayOf));
  const sections =
    group === "day"
      ? [...days].map((day) => {
          const isOfDay = (entry: { at: Date }) => dayOf(entry) === day;
          const all = { changes: changes.filter(isOfDay), imports: imports.filter(isOfDay) };
          return { key: day, title: day, groups: [{ key: day, title: null, ...all }] };
        })
      : inGroups({ changes, imports }, names, { people, accounts: await accountsFor(user.id) }, messages);
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} note={texts.note} current="log">
      <div className="space-y-8">
        <div className="space-y-4">
          <Choices
            label={texts.doneBy}
            choices={[{ id: undefined, name: texts.everybody }, { id: "import", name: texts.import }, ...people].map(
              ({ id, name }) => ({ name, path: pathFor({ by: id, group }), isChosen: id === by }),
            )}
          />
          <Choices
            label={messages.changes.groupedBy}
            choices={GROUPINGS.map((id) => ({
              name: messages.changes.groupings[id],
              path: pathFor({ by, group: id, before }),
              isChosen: id === group,
            }))}
          />
        </div>
        {days.size === 0 && <p className={hint}>{texts.empty}</p>}
        {sections.map(({ key, title, groups }) => (
          <section key={key} className="space-y-3">
            <h2 className={`${heading} break-words`}>{title}</h2>
            <div className={list}>
              {groups.map((some) => (
                <ChangeGroupList
                  key={some.key}
                  group={some}
                  names={names}
                  messages={messages}
                  hasDay={group !== "day"}
                />
              ))}
            </div>
          </section>
        ))}
        {older !== null && (
          <Link href={pathFor({ by, group, before: older })} prefetch={false} className={secondaryButton}>
            {texts.older}
          </Link>
        )}
      </div>
    </SignedInPage>
  );
}
