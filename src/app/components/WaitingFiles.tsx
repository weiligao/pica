"use client";

import { fill, type Messages } from "@/lib/i18n";
import type { PendingReason } from "@/lib/import/document";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { hint, list } from "./styles";
import { send, useAction } from "./useAction";

/** Files nothing was imported from, each with what to do; `canClose` for the owner. */
export function WaitingFiles({
  files,
  canClose,
  messages: m,
}: {
  files: { id: string; name: string; folder: string; reason: PendingReason | null }[];
  canClose: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;

  return (
    <>
      <p className={hint}>{files.length > 0 ? texts.waitingHint : texts.waitingEmpty}</p>
      {files.length > 0 && (
        <ul className={list}>
          {files.map(({ id, name, folder, reason }) => (
            <li key={id} className="flex items-start justify-between gap-3 px-4 py-2 text-sm text-rock-800">
              <div className="min-w-0 space-y-1 py-2 break-words">
                <h3 className="font-medium text-rock-900">{name}</h3>
                {reason && <p>{m.pendingReasons[reason]}</p>}
                <p className="text-rock-600">{fill(texts.folder, { folder })}</p>
              </div>
              {canClose && (
                <RemoveButton
                  label={fill(texts.close, { name })}
                  disabled={isBusy}
                  onClick={() =>
                    act(async () => {
                      await send("PATCH", `/api/documents/${id}`, { status: "closed" });
                      return { text: fill(texts.closed, { name }) };
                    })
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}
