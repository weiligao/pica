import { AppPage } from "@/app/components/AppPage";
import { InvitePanel } from "@/app/components/InvitePanel";
import { heading } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { fill, formatDate, getMessages } from "@/lib/i18n";
import { requireUser } from "@/server/auth/page";
import { groupOf } from "@/server/auth/users";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).group.title };
}

export default async function GroupPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { members, invitations } = await groupOf(user.id);
  return (
    <AppPage messages={messages} title={messages.group.title} current="group">
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>{messages.group.membersTitle}</h2>
          <p className="text-sm text-rock-600">{messages.group.intro}</p>
          <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
            {members.map(({ id, name }) => (
              <li key={id} className="px-4 py-3 text-sm break-words text-rock-800">
                {id === user.id ? fill(messages.group.you, { name }) : name}
              </li>
            ))}
          </ul>
        </section>
        <InvitePanel
          invitations={invitations.map(({ id, expiresAt }) => ({ id, date: formatDate(expiresAt, messages) }))}
          messages={messages}
        />
      </div>
    </AppPage>
  );
}
