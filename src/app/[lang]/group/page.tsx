import { AppPage } from "@/app/components/AppPage";
import { InvitePanel } from "@/app/components/InvitePanel";
import { MemberList } from "@/app/components/MemberList";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { fill, formatDate, getMessages } from "@/lib/i18n";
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
    <AppPage messages={messages} title={messages.group.title} current="group">
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>{messages.group.membersTitle}</h2>
          <p className="text-sm text-rock-600">
            {messages.group.intro}
            {!user.isOwner && ` ${fill(messages.group.onlyOwner, { name: owner?.name ?? "" })}`}
          </p>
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
    </AppPage>
  );
}
