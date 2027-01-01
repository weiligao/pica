import { redirect } from "next/navigation";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { CopyButton } from "@/app/components/CopyButton";
import { DryRunBadge } from "@/app/components/DryRunBadge";
import { DryRunFiles } from "@/app/components/DryRunFiles";
import { DryRunSwitch } from "@/app/components/DryRunSwitch";
import { Explained } from "@/app/components/Explained";
import { ExternalLink } from "@/app/components/ExternalLink";
import { heading, hint, secondaryButton } from "@/app/components/styles";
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
    redirect(localePath(locale, "/profile"));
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
  const steps: { title: string; text: string; more?: string[]; link?: { path: string; text: string } }[] = [
    {
      ...texts.steps.block,
      more: [texts.blockSteps, texts.blockWhy],
      link: { path: "/customize/connectors/yours", text: texts.connectors },
    },
    texts.steps.start,
    { ...texts.steps.run, link: { path: "/code/routines", text: texts.routines } },
    texts.steps.read,
    texts.steps.end,
  ];
  return (
    <AppPage
      messages={messages}
      title={texts.page}
      current="profile"
      above={
        <BackLink href={localePath(locale, "/profile")} className="mb-4 min-h-6">
          {messages.profile.title}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <section className="space-y-3 text-sm text-rock-800">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className={heading}>
              <Explained title={texts.title} closeLabel={messages.common.close}>
                <p>{texts.intro}</p>
              </Explained>
            </h2>
            <DryRunBadge isOn={dryRun !== null} messages={messages} />
          </div>
          <p>{dryRun ? texts.on : texts.off}</p>
          <DryRunSwitch isOn={dryRun !== null} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>{texts.stepsTitle}</h2>
          <ol className="space-y-3">
            {steps.map(({ title, text, more, link }, i) => (
              <li key={title} className="flex gap-3 rounded-md border border-rock-200 bg-surface p-4 text-sm">
                <span aria-hidden="true" className="font-bold text-glacier-600 tabular-nums">
                  {i + 1}
                </span>
                <div className="min-w-0 space-y-2 text-rock-700">
                  <h3 className="font-medium text-rock-900">
                    {more ? (
                      <Explained title={title} closeLabel={messages.common.close}>
                        {more.map((paragraph) => (
                          <p key={paragraph}>{paragraph}</p>
                        ))}
                      </Explained>
                    ) : (
                      title
                    )}
                  </h3>
                  <p>{text}</p>
                  {link && (
                    <ExternalLink href={`${CLAUDE}${link.path}`} className={secondaryButton} messages={messages}>
                      {link.text}
                    </ExternalLink>
                  )}
                </div>
              </li>
            ))}
          </ol>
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
