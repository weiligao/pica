import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { SuspicionRules } from "@/app/components/SuspicionRules";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { suspicionLimitsFor } from "@/server/suspicious";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).suspicionRules.title };
}

export default async function SuspicionRulesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.suspicionRules;
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      note={texts.intro}
      current="home"
      above={
        <BackLink href={localePath(locale, "/check")} className="mb-4 min-h-6">
          {messages.check.title}
        </BackLink>
      }
    >
      <SuspicionRules limits={await suspicionLimitsFor(user.id)} messages={messages} />
    </AppPage>
  );
}
