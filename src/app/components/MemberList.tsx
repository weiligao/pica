"use client";

import { fill, type Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Who is in the family; `canRemove` for the owner. */
export function MemberList({
  members,
  userId,
  canRemove,
  messages: m,
}: {
  members: { id: string; name: string }[];
  userId: string;
  canRemove: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);

  const remove = (id: string, name: string) => {
    if (window.confirm(fill(m.group.confirmRemove, { name }))) {
      act(async () => {
        await send("DELETE", `/api/members/${encodeURIComponent(id)}`);
        return { text: fill(m.group.removed, { name }) };
      });
    }
  };

  return (
    <>
      <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
        {members.map(({ id, name }) => (
          <li key={id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-1.5 text-sm text-rock-800">
            <span className="min-w-0 break-words">{id === userId ? fill(m.group.you, { name }) : name}</span>
            {canRemove && id !== userId && (
              <button
                type="button"
                className={secondaryButton}
                disabled={isBusy}
                aria-label={fill(m.group.removeMember, { name })}
                onClick={() => remove(id, name)}
              >
                {m.group.remove}
              </button>
            )}
          </li>
        ))}
      </ul>
      <Notice {...outcome} />
    </>
  );
}
