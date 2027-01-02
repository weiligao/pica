import { BackLink } from "@/app/components/BackLink";
import { Explained } from "@/app/components/Explained";
import { InvitePanel } from "@/app/components/InvitePanel";
import { MemberList } from "@/app/components/MemberList";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { fill, formatDate, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).group.title };
}

export default async function GroupPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { members, invitations } = await family();
  const owner = members.find(({ isOwner }) => isOwner);
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={messages.group.title}
      current="settings"
      above={
        <BackLink href={localePath(locale, "/settings")} className="mb-4 min-h-6">
          {messages.settings.title}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>
            <Explained title={messages.group.membersTitle} closeLabel={messages.common.close}>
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
      </div>
    </SignedInPage>
  );
}
