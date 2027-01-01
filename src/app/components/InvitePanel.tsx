"use client";

import { useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Notice } from "./Notice";
import { createInvitation } from "./passkeyFlow";
import { RemoveButton } from "./RemoveButton";
import { ShownOnce } from "./ShownOnce";
import { heading, hint, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Inviting somebody to the group, and its open invitations. `date` is ready to show. */
export function InvitePanel({
  invitations,
  messages: m,
}: {
  invitations: { id: string; date: string }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [link, setLink] = useState<string | null>(null);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const invite = () => {
    setIsWithdrawing(false);
    act(async () => {
      const result = await createInvitation();
      if (!result.ok) {
        return { text: result.failure === "refused" ? m.auth.failed : m.auth[result.failure], isError: true };
      }
      setLink(`${window.location.origin}${localePath(m.locale, "/join")}#${result.token}`);
      return { text: null };
    });
  };
  const withdraw = (id: string) => {
    setIsWithdrawing(true);
    act(async () => {
      await send("DELETE", `/api/invitations/${id}`);
      // It may be the one just shown.
      setLink(null);
      return { text: m.group.withdrawn };
    });
  };
  // Next to what was clicked, and still there once the last invitation is gone.
  const notice = <Notice {...outcome} />;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className={heading}>{m.group.inviteTitle}</h2>
        <p className={hint}>{m.group.inviteHint}</p>
        {link && (
          <ShownOnce key={link} title={m.group.linkTitle} text={m.group.linkText} secret={link} messages={m.copy} />
        )}
        <button type="button" className={primaryButton} disabled={isBusy} onClick={invite}>
          {m.group.invite}
        </button>
        {!isWithdrawing && notice}
      </section>
      {invitations.length > 0 && (
        <section className="space-y-3">
          <h2 className={heading}>{m.group.openTitle}</h2>
          <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
            {invitations.map(({ id, date }) => (
              <li key={id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-800">
                {fill(m.group.openInvitation, { date })}
                <RemoveButton
                  label={fill(m.group.withdrawInvitation, { date })}
                  disabled={isBusy}
                  onClick={() => withdraw(id)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {isWithdrawing && notice}
    </div>
  );
}
