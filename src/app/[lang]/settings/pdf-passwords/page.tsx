import { BackLink } from "@/app/components/BackLink";
import { PdfPasswords } from "@/app/components/PdfPasswords";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { canSavePdfPasswords, pdfPasswordsFor } from "@/server/import/pdf-passwords";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).pdfPasswords.title };
}

/** For everybody in the family, as each may have protected statements. */
export default async function PdfPasswordsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={messages.pdfPasswords.title}
      note={messages.pdfPasswords.intro}
      current="settings"
      above={
        <BackLink href={localePath(locale, "/settings")} className="mb-4 min-h-6">
          {messages.settings.title}
        </BackLink>
      }
    >
      <div className="max-w-2xl space-y-6">
        <PdfPasswords passwords={await pdfPasswordsFor(user.id)} canSave={canSavePdfPasswords()} messages={messages} />
      </div>
    </SignedInPage>
  );
}
