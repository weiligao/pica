import Link from "next/link";
import { AppPage } from "@/app/components/AppPage";
import { SignUpForm } from "@/app/components/SignUpForm";
import { hint, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireNobody } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).recover.title };
}

export default async function RecoverPage() {
  const locale = await pageLocale();
  await requireNobody(locale, "recover");
  const messages = getMessages(locale);
  return (
    <AppPage messages={messages} title={messages.recover.title}>
      <div className="space-y-6">
        <p className="text-rock-700">{messages.recover.intro}</p>
        <SignUpForm kind="recover" messages={messages} />
        <p className={hint}>{messages.recover.noCode}</p>
        <Link href={localePath(locale, "/login")} className={textLink}>
          {messages.recover.back}
        </Link>
      </div>
    </AppPage>
  );
}
