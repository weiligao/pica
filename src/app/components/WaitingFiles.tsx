"use client";

import { fill, type Messages } from "@/lib/i18n";
import type { PendingReason } from "@/lib/import/document";
import { Notice } from "./Notice";
import { OneDriveLink } from "./OneDriveLink";
import { hint, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Files nothing was imported from, each with what to do. */
export function WaitingFiles({
  files,
  messages: m,
}: {
  files: { id: string; onedriveId: string; name: string; folder: string; reason: PendingReason | null }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;

  return (
    <>
      <p className={hint}>{files.length > 0 ? texts.waitingHint : texts.waitingEmpty}</p>
      {files.length > 0 && (
        <ul className={list}>
          {files.map(({ id, onedriveId, name, folder, reason }) => (
            <li key={id} className="space-y-3 p-4 text-sm text-rock-800">
              <div className="space-y-1 break-words">
                <h3 id={`waiting-${id}`} className="font-medium text-rock-900">
                  {name}
                </h3>
                {reason && <p>{m.pendingReasons[reason]}</p>}
                <p className="text-rock-600">
                  {fill(texts.folder, { folder })} <OneDriveLink fileId={onedriveId} messages={m} />
                </p>
              </div>
              <button
                type="button"
                className={secondaryButton}
                aria-describedby={`waiting-${id}`}
                disabled={isBusy}
                onClick={() =>
                  act(async () => {
                    await send("PATCH", `/api/documents/${id}`, { status: "closed" });
                    return { text: fill(texts.closed, { name }) };
                  })
                }
              >
                <svg
                  aria-hidden="true"
                  className="mr-2 -ml-1 size-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                {texts.close}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}
