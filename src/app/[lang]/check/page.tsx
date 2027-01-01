import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { MissingStatements } from "@/app/components/MissingStatements";
import { Questions } from "@/app/components/Questions";
import { heading } from "@/app/components/styles";
import { WaitingFiles } from "@/app/components/WaitingFiles";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { toCheck } from "@/server/figures";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).check.title };
}

export default async function CheckPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { questions, waiting, missing } = await toCheck(user.id);
  const { members } = await family();
  const texts = messages.check;
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      current="home"
      above={
        <BackLink href={localePath(locale, "/")} className="mb-4 min-h-6">
          {messages.nav.home}
        </BackLink>
      }
    >
      <p className="mb-8 text-sm text-rock-600">{texts.intro}</p>
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>{texts.questionsTitle}</h2>
          <Questions questions={questions} members={members} canEdit={user.isOwner} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>{texts.waitingTitle}</h2>
          <WaitingFiles files={waiting} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>{texts.missingTitle}</h2>
          <MissingStatements missing={missing} messages={messages} />
        </section>
      </div>
    </AppPage>
  );
}
