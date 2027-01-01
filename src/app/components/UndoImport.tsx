"use client";

import { useRouter } from "next/navigation";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Notice } from "./Notice";
import { secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Takes a document's import back after asking, and then shows the document, which says what to do next. */
export function UndoImport({
  documentId,
  confirm,
  messages: m,
}: {
  documentId: string;
  confirm: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const router = useRouter();

  const undo = () => {
    if (window.confirm(confirm)) {
      act(async () => {
        await send("PATCH", `/api/documents/${documentId}`, { status: "undone" });
        router.push(localePath(m.locale, `/documents/${documentId}`));
        return { text: m.documents.undone };
      });
    }
  };
  return (
    <div className="space-y-3">
      <button type="button" className={secondaryButton} disabled={isBusy} onClick={undo}>
        {m.documents.undo}
      </button>
      <Notice {...outcome} />
    </div>
  );
}
