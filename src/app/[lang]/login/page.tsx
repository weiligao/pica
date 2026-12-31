import Link from "next/link";
import { AppPage } from "@/app/components/AppPage";
import { SignInButton } from "@/app/components/SignInButton";
import { hint, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireNobody } from "@/server/auth/page";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).login.title };
}

export default async function LoginPage() {
  const locale = await pageLocale();
  await requireNobody(locale, "login");
  const messages = getMessages(locale);
  return (
    <AppPage messages={messages} title={messages.login.title}>
      <div className="space-y-6">
        <p className={hint}>{messages.auth.passkeyHint}</p>
        <SignInButton messages={messages} />
        <p>
          <Link href={localePath(locale, "/recover")} className={textLink}>
            {messages.login.recover}
          </Link>
        </p>
        <p className={hint}>{messages.login.noAccount}</p>
      </div>
    </AppPage>
  );
}
