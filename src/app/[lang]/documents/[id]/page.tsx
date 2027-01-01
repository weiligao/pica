import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { OneDriveLink } from "@/app/components/OneDriveLink";
import { heading, list, textLink } from "@/app/components/styles";
import { UndoImport } from "@/app/components/UndoImport";
import { pageLocale } from "@/app/page-locale";
import { documentKindName } from "@/lib/document-text";
import { formatTime, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { documentWithLog } from "@/server/figures";

/** Not the file's name, which would stay in the browser's history. */
export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).documents.document };
}

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const id = z.uuid().safeParse((await params).id);
  const document = id.success ? await documentWithLog(user.id, id.data) : null;
  if (!document) {
    notFound();
  }
  const { documents: texts, documentStatus, pendingReasons } = messages;
  const { statement, reason } = document;
  return (
    <AppPage
      messages={messages}
      title={document.name}
      current="documents"
      above={
        <BackLink href={localePath(locale, "/documents")} className="mb-4 min-h-6">
          {texts.back}
        </BackLink>
      }
    >
      <div className="space-y-8 text-sm text-rock-800">
        <dl className="space-y-3 break-words">
          {[
            [texts.kind, documentKindName(document, messages)],
            [texts.status, documentStatus[document.status]],
            [texts.folder, document.folder],
          ].map(([term, value]) => (
            <div key={term}>
              <dt className="font-medium text-rock-900">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {reason && <p>{pendingReasons[reason]}</p>}
        {document.status === "undone" && <p>{texts.undoneHint}</p>}
        <p className="flex flex-wrap gap-x-6 gap-y-3">
          <OneDriveLink fileId={document.onedriveId} messages={messages} />
          {statement && (
            <Link href={localePath(locale, `/accounts/${statement.accountId}/${statement.id}`)} className={textLink}>
              {texts.toStatement}
            </Link>
          )}
        </p>
        <section className="space-y-3">
          <h2 className={heading}>{texts.logTitle}</h2>
          <ol className={list}>
            {document.log.map((entry) => (
              <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 px-4 py-3">
                <span>{messages.importEvents[entry.event]}</span>{" "}
                <span className="text-rock-600">{formatTime(entry.at, messages)}</span>
              </li>
            ))}
          </ol>
        </section>
        {user.isOwner && document.status === "filed" && !statement && (
          <UndoImport documentId={document.id} confirm={texts.confirmUndo} messages={messages} />
        )}
      </div>
    </AppPage>
  );
}
