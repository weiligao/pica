import { DryRunBadge } from "@/app/components/DryRunBadge";
import { RowLink } from "@/app/components/RowLink";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { currentDryRun } from "@/server/import/dry-run";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).settings.title };
}

/** The settings of the app. What is only for oneself is on `/profile`. What only the owner can change is apart, and only shown to them. */
export default async function SettingsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.settings;
  const isDryRun = user.isOwner && (await currentDryRun()) !== null;
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} current="settings">
      <div className="space-y-8">
        <div className="space-y-3">
          <RowLink href={localePath(locale, "/group")}>{messages.group.title}</RowLink>
          <RowLink href={localePath(locale, "/check/rules")}>{messages.suspicionRules.title}</RowLink>
          <RowLink href={localePath(locale, "/settings/pdf-passwords")}>{messages.pdfPasswords.title}</RowLink>
        </div>
        {user.isOwner && (
          <section className="space-y-3">
            <h2 className={heading}>{texts.ownerTitle}</h2>
            <p className={hint}>{texts.ownerHint}</p>
            <RowLink href={localePath(locale, "/import/setup")}>{messages.importSetup.title}</RowLink>
            <RowLink href={localePath(locale, "/import")}>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {messages.dryRun.title}
                {isDryRun && <DryRunBadge isOn messages={messages} />}
              </span>
            </RowLink>
          </section>
        )}
      </div>
    </SignedInPage>
  );
}
