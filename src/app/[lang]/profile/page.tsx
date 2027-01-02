import { CurrencyForm } from "@/app/components/CurrencyForm";
import { LanguageForm } from "@/app/components/LanguageForm";
import { ProfilePanel } from "@/app/components/ProfilePanel";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { formatDate, getMessages } from "@/lib/i18n";
import { requireUser } from "@/server/auth/page";
import { passkeysOf } from "@/server/auth/users";
import { totalsCurrencyOf } from "@/server/currencies";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).profile.title };
}

export default async function ProfilePage() {
  const locale = await pageLocale();
  const user = await requireUser();
  const messages = getMessages(locale);
  const passkeys = await passkeysOf(user.id);
  return (
    <SignedInPage user={user} messages={messages} title={messages.profile.title} current="profile">
      <LanguageForm messages={messages} />
      <CurrencyForm current={await totalsCurrencyOf(user.id)} messages={messages} />
      <ProfilePanel
        passkeys={passkeys.map(({ id, createdAt }) => ({ id, date: formatDate(createdAt, messages) }))}
        messages={messages}
      />
    </SignedInPage>
  );
}
