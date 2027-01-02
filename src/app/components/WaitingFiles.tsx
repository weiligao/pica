"use client";

import { fill, type Messages } from "@/lib/i18n";
import type { PendingReason } from "@/lib/import/document";
import { Notice } from "./Notice";
import { OneDriveLink } from "./OneDriveLink";
import { hint, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Files nothing was imported from, by what to do with them, the most first. */
export function WaitingFiles({
  files,
  messages: m,
}: {
  files: { id: string; onedriveId: string; name: string; folder: string; reason: PendingReason | null }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;
  const byReason = [...Map.groupBy(files, ({ reason }) => reason)].sort(([, a], [, b]) => b.length - a.length);

  return (
    <>
      {files.length === 0 && <p className={hint}>{texts.waitingEmpty}</p>}
      {byReason.map(([reason, waiting]) => (
        <div key={reason} role="group" aria-labelledby={`reason-${reason}`} className={list}>
          {reason && (
            <p id={`reason-${reason}`} className="bg-rock-100 p-4 text-sm break-words text-rock-900">
              {m.pendingReasons[reason]}
            </p>
          )}
          <ul className="divide-y divide-rock-200">
            {waiting.map(({ id, onedriveId, name, folder }) => (
              <li key={id} className="space-y-3 p-4 text-sm text-rock-800">
                <div className="space-y-1 break-words">
                  <h3 id={`waiting-${id}`} className="font-medium text-rock-900">
                    {name}
                  </h3>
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
        </div>
      ))}
      <Notice {...outcome} />
    </>
  );
}
