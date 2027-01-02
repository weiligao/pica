import { DocumentList } from "@/app/components/DocumentList";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { fill, formatDate, formatDay, getMessages } from "@/lib/i18n";
import { requireUser } from "@/server/auth/page";
import { allDocuments } from "@/server/figures";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).documents.title };
}

export default async function DocumentsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const documents = await allDocuments(user.id);
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={messages.documents.title}
      note={messages.documents.intro}
      current="documents"
    >
      <DocumentList
        documents={documents.map(({ id, name, status, kind, createdAt, day }) => ({
          id,
          name,
          status,
          kind,
          year: day?.slice(0, 4) ?? null,
          date: day
            ? formatDay(day, messages)
            : fill(messages.documents.imported, { date: formatDate(createdAt, messages) }),
        }))}
        messages={messages}
      />
    </SignedInPage>
  );
}
