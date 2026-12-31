import { AppPage } from "@/app/components/AppPage";
import { SignUpForm } from "@/app/components/SignUpForm";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { requireNobody } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).setup.title };
}

export default async function SetupPage() {
  const locale = await pageLocale();
  await requireNobody(locale, "setup");
  const messages = getMessages(locale);
  return (
    <AppPage messages={messages} title={messages.setup.title}>
      <p className="mb-6 text-rock-700">{messages.setup.intro}</p>
      <SignUpForm kind="setup" messages={messages} />
    </AppPage>
  );
}
