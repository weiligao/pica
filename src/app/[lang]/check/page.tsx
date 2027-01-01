import { AppPage } from "@/app/components/AppPage";
import { MissingStatements } from "@/app/components/MissingStatements";
import { Questions } from "@/app/components/Questions";
import { heading } from "@/app/components/styles";
import { WaitingFiles } from "@/app/components/WaitingFiles";
import { pageLocale } from "@/app/page-locale";
import { fill, getMessages } from "@/lib/i18n";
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
    <AppPage messages={messages} title={texts.title} current="check">
      <div className="mb-8 space-y-2 text-sm text-rock-600">
        <p>{texts.intro}</p>
        {!user.isOwner && <p>{fill(texts.onlyOwner, { name: members.find(({ isOwner }) => isOwner)?.name ?? "" })}</p>}
      </div>
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className={heading}>{texts.questionsTitle}</h2>
          <Questions questions={questions} members={members} canAnswer={user.isOwner} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>{texts.waitingTitle}</h2>
          <WaitingFiles files={waiting} canClose={user.isOwner} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>{texts.missingTitle}</h2>
          <MissingStatements missing={missing} canAnswer={user.isOwner} messages={messages} />
        </section>
      </div>
    </AppPage>
  );
}
