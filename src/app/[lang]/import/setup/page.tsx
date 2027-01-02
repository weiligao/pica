import { redirect } from "next/navigation";
import { BackLink } from "@/app/components/BackLink";
import { CopyButton } from "@/app/components/CopyButton";
import { ImportFoldersForm } from "@/app/components/ImportFoldersForm";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { importFoldersNow } from "@/server/import/folders";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).importSetup.title };
}

/** For the owner only, like the import itself. */
export default async function ImportSetupPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  if (!user.isOwner) {
    redirect(localePath(locale, "/settings"));
  }
  const messages = getMessages(locale);
  const texts = messages.importSetup;
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={texts.title}
      current="settings"
      above={
        <BackLink href={localePath(locale, "/settings")} className="mb-4 min-h-6">
          {messages.settings.title}
        </BackLink>
      }
    >
      <div className="max-w-2xl space-y-8">
        <ImportFoldersForm {...await importFoldersNow()} messages={messages} />
        <section className="space-y-3">
          <h2 className={heading}>{texts.promptTitle}</h2>
          <p className="text-sm text-rock-800">{texts.promptHint}</p>
          <p className="rounded-md border border-rock-200 bg-surface p-4 text-sm text-rock-900 select-all">
            {texts.prompt}
          </p>
          <CopyButton text={texts.prompt} messages={{ ...messages.copy, button: texts.copyPrompt }} />
        </section>
      </div>
    </SignedInPage>
  );
}
