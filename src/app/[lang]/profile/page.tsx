import { CurrencyForm } from "@/app/components/CurrencyForm";
import { DryRunBadge } from "@/app/components/DryRunBadge";
import { ProfilePanel } from "@/app/components/ProfilePanel";
import { AppPage } from "@/app/components/AppPage";
import { RowLink } from "@/app/components/RowLink";
import { pageLocale } from "@/app/page-locale";
import { formatDate, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { passkeysOf } from "@/server/auth/users";
import { totalsCurrencyOf } from "@/server/currencies";
import { currentDryRun } from "@/server/import/dry-run";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).profile.title };
}

export default async function ProfilePage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const isDryRun = user.isOwner && (await currentDryRun()) !== null;
  const passkeys = await passkeysOf(user.id);
  return (
    <AppPage messages={messages} title={messages.profile.title} current="profile">
      <div className="mb-8 space-y-3">
        <RowLink href={localePath(locale, "/group")}>{messages.group.title}</RowLink>
        {user.isOwner && <RowLink href={localePath(locale, "/import/setup")}>{messages.importSetup.title}</RowLink>}
        {user.isOwner && (
          <RowLink href={localePath(locale, "/import")}>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {messages.dryRun.title}
              {isDryRun && <DryRunBadge isOn messages={messages} />}
            </span>
          </RowLink>
        )}
      </div>
      <CurrencyForm current={await totalsCurrencyOf(user.id)} messages={messages} />
      <ProfilePanel
        passkeys={passkeys.map(({ id, createdAt }) => ({ id, date: formatDate(createdAt, messages) }))}
        messages={messages}
      />
    </AppPage>
  );
}
