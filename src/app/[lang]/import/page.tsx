import { redirect } from "next/navigation";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { CopyButton } from "@/app/components/CopyButton";
import { DryRunFiles } from "@/app/components/DryRunFiles";
import { DryRunSwitch } from "@/app/components/DryRunSwitch";
import { Explained } from "@/app/components/Explained";
import { ExternalLink } from "@/app/components/ExternalLink";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { anonymousSummary, sortFiles } from "@/lib/dry-run";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { currentDryRun, dryRunReport } from "@/server/import/dry-run";

const CLAUDE = "https://claude.ai";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).dryRun.page };
}

/** For the owner only, like the import itself. */
export default async function ImportPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  if (!user.isOwner) {
    redirect(localePath(locale, "/check"));
  }
  const messages = getMessages(locale);
  const texts = messages.dryRun;
  const dryRun = await currentDryRun();
  const report = dryRun && (await dryRunReport(dryRun.id));
  const { difficult, fine, open } = sortFiles(report?.files ?? []);
  const groups = [
    { title: texts.difficult, hint: texts.difficultHint, files: difficult },
    { title: texts.fine, hint: texts.fineHint, files: fine },
    { title: texts.open, hint: texts.openHint, files: open },
  ].filter(({ files }) => files.length > 0);
  return (
    <AppPage
      messages={messages}
      title={texts.page}
      current="home"
      above={
        <BackLink href={localePath(locale, "/check")} className="mb-4 min-h-6">
          {messages.check.title}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <section className="space-y-3 text-sm text-rock-800">
          <h2 className={heading}>
            <Explained title={texts.title} closeLabel={messages.common.close}>
              <p>{texts.intro}</p>
            </Explained>
          </h2>
          <p>{dryRun ? texts.on : texts.off}</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              {texts.stepBlock}{" "}
              <ExternalLink href={`${CLAUDE}/customize/connectors/yours`}>{texts.connectors}</ExternalLink>{" "}
              <Explained title={texts.blockTitle} closeLabel={messages.common.close}>
                <p>{texts.blockSteps}</p>
                <p>{texts.blockWhy}</p>
              </Explained>
            </li>
            <li>{texts.stepStart}</li>
            <li>
              {texts.stepRun} <ExternalLink href={`${CLAUDE}/code/routines`}>{texts.routines}</ExternalLink>
            </li>
            <li>{texts.stepRead}</li>
            <li>{texts.stepEnd}</li>
          </ol>
          <DryRunSwitch isOn={dryRun !== null} messages={messages} />
        </section>
        {dryRun && groups.length === 0 && <p className={hint}>{texts.empty}</p>}
        {report?.wouldStop && <p className="text-sm text-alert">{texts.wouldStop}</p>}
        {groups.map(({ title, hint: explanation, files }) => (
          <section key={title} className="space-y-3">
            <h2 className={heading}>
              <Explained title={`${title} (${files.length})`} closeLabel={messages.common.close}>
                <p>{explanation}</p>
              </Explained>
            </h2>
            <DryRunFiles files={files} messages={messages} />
          </section>
        ))}
        {report && groups.length > 0 && (
          <section className="space-y-3">
            <h2 className={heading}>
              <Explained title={texts.summaryTitle} closeLabel={messages.common.close}>
                <p>{texts.summaryHint}</p>
              </Explained>
            </h2>
            <CopyButton text={anonymousSummary([...difficult, ...fine, ...open])} messages={messages.copy} />
          </section>
        )}
      </div>
    </AppPage>
  );
}
