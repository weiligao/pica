"use client";

import { fill, type Messages } from "@/lib/i18n";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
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
    act(async () => {
      await send("DELETE", `/api/members/${encodeURIComponent(id)}`);
      return { text: fill(m.group.removed, { name }) };
    });
  };

  return (
    <>
      <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
        {members.map(({ id, name }) => (
          <li key={id} className="flex min-h-15 items-center justify-between gap-3 px-4 py-2 text-sm text-rock-800">
            <span className="min-w-0 break-words">{id === userId ? fill(m.group.you, { name }) : name}</span>
            {canRemove && id !== userId && (
              <Confirm
                question={{
                  title: fill(m.group.confirmRemove.title, { name }),
                  text: fill(m.group.confirmRemove.text, { name }),
                  action: m.group.confirmRemove.action,
                }}
                cancelLabel={m.common.cancel}
                onConfirm={() => remove(id, name)}
                trigger={(ask) => (
                  <RemoveButton label={fill(m.group.removeMember, { name })} disabled={isBusy} onClick={ask} />
                )}
              />
            )}
          </li>
        ))}
      </ul>
      <Notice {...outcome} />
    </>
  );
}
