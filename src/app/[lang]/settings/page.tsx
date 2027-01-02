import { DryRunBadge } from "@/app/components/DryRunBadge";
import { Explained } from "@/app/components/Explained";
import { InvitePanel } from "@/app/components/InvitePanel";
import { MemberList } from "@/app/components/MemberList";
import { RowLink } from "@/app/components/RowLink";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { fill, formatDate, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { currentDryRun } from "@/server/import/dry-run";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).settings.title };
}

/** Who is in the family, and the settings of the app. What is only for oneself is on `/profile`. What only the owner can change is apart, and only shown to them. */
export default async function SettingsPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.settings;
  const { members, invitations } = await family();
  const owner = members.find(({ isOwner }) => isOwner);
  const isDryRun = user.isOwner && (await currentDryRun()) !== null;
  return (
    <SignedInPage user={user} messages={messages} title={texts.title} current="settings">
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>
            <Explained title={messages.group.title} closeLabel={messages.common.close}>
              <p>{messages.group.intro}</p>
            </Explained>
          </h2>
          {!user.isOwner && <p className={hint}>{fill(messages.group.onlyOwner, { name: owner?.name ?? "" })}</p>}
          <MemberList
            members={members.map(({ id, name }) => ({ id, name }))}
            userId={user.id}
            canRemove={user.isOwner}
            messages={messages}
          />
        </section>
        {user.isOwner && (
          <InvitePanel
            invitations={invitations.map(({ id, expiresAt }) => ({ id, date: formatDate(expiresAt, messages) }))}
            messages={messages}
          />
        )}
        <section className="space-y-3">
          <h2 className={heading}>{texts.importTitle}</h2>
          <RowLink href={localePath(locale, "/settings/pdf-passwords")}>{messages.pdfPasswords.title}</RowLink>
          {user.isOwner && (
            <>
              <p className={hint}>{texts.ownerHint}</p>
              <RowLink href={localePath(locale, "/import/setup")}>{messages.importSetup.title}</RowLink>
              <RowLink href={localePath(locale, "/import")}>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {messages.dryRun.title}
                  {isDryRun && <DryRunBadge isOn messages={messages} />}
                </span>
              </RowLink>
            </>
          )}
        </section>
      </div>
    </SignedInPage>
  );
}
