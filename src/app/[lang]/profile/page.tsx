import { CurrencyForm } from "@/app/components/CurrencyForm";
import { ProfilePanel } from "@/app/components/ProfilePanel";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { pageLocale } from "@/app/page-locale";
import { formatDate, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { passkeysOf } from "@/server/auth/users";
import { totalsCurrencyOf } from "@/server/currencies";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).profile.title };
}

export default async function ProfilePage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const passkeys = await passkeysOf(user.id);
  return (
    <AppPage
      messages={messages}
      title={messages.profile.title}
      current="settings"
      above={
        <BackLink href={localePath(locale, "/settings")} className="mb-4 min-h-6">
          {messages.settings.title}
        </BackLink>
      }
    >
      <CurrencyForm current={await totalsCurrencyOf(user.id)} messages={messages} />
      <ProfilePanel
        passkeys={passkeys.map(({ id, createdAt }) => ({ id, date: formatDate(createdAt, messages) }))}
        messages={messages}
      />
    </AppPage>
  );
}
