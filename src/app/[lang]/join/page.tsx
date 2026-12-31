import { AppPage } from "@/app/components/AppPage";
import { SignUpForm } from "@/app/components/SignUpForm";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { requireNobody } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).join.title };
}

/** The invitation itself is after the "#" in the address; the form reads it. */
export default async function JoinPage() {
  const locale = await pageLocale();
  await requireNobody(locale, "join");
  const messages = getMessages(locale);
  return (
    <AppPage messages={messages} title={messages.join.title}>
      <div className="mb-6 space-y-2 text-rock-700">
        <p>{messages.join.intro}</p>
        <p>{messages.join.operator}</p>
      </div>
      <SignUpForm kind="join" messages={messages} />
    </AppPage>
  );
}
