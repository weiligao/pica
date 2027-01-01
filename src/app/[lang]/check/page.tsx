import Link from "next/link";
import { AppPage } from "@/app/components/AppPage";
import { Questions } from "@/app/components/Questions";
import { heading, hint, list } from "@/app/components/styles";
import { WaitingFiles } from "@/app/components/WaitingFiles";
import { pageLocale } from "@/app/page-locale";
import { accountLine, accountName } from "@/lib/account-text";
import { fill, formatPeriod, getMessages } from "@/lib/i18n";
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
          <p className={hint}>{missing.length > 0 ? texts.missingHint : texts.missingEmpty}</p>
          {missing.length > 0 && (
            <ul className={list}>
              {missing.map(({ account, ...days }) => (
                <li key={`${account.id} ${days.firstDay}`}>
                  <Link
                    href={localePath(locale, `/accounts/${account.id}`)}
                    className="block px-4 py-3 text-sm break-words text-rock-800 hover:bg-rock-100"
                  >
                    <span className="block font-medium text-rock-900">{formatPeriod(days, messages)}</span>{" "}
                    <span className="block text-rock-600">
                      {accountName(account, messages)} · {accountLine(account, messages)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppPage>
  );
}
