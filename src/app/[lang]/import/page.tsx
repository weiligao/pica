import { redirect } from "next/navigation";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { CopyButton } from "@/app/components/CopyButton";
import { DryRunBadge } from "@/app/components/DryRunBadge";
import { DryRunFiles } from "@/app/components/DryRunFiles";
import { DryRunSwitch } from "@/app/components/DryRunSwitch";
import { Explained } from "@/app/components/Explained";
import { ExternalLink } from "@/app/components/ExternalLink";
import { RefreshButton } from "@/app/components/RefreshButton";
import { heading, hint, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { anonymousSummary, sortFiles } from "@/lib/dry-run";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { requireUser } from "@/server/auth/page";
import { currentDryRun, dryRunReport } from "@/server/import/dry-run";

const CLAUDE = "https://claude.ai";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).dryRun.title };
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
  const steps: { title: string; more?: string[]; link?: { path: string; text: string } }[] = [
    {
      title: texts.steps.block,
      more: [texts.blockSteps, texts.blockWhy],
      link: { path: "/customize/connectors/yours", text: texts.connectors },
    },
    { title: texts.steps.start },
    {
      title: texts.steps.run,
      more: [texts.runHow, texts.runFiles],
      link: { path: "/code/routines", text: texts.routines },
    },
    { title: texts.steps.read },
    { title: texts.steps.end },
  ];
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      note={texts.intro}
      badge={<DryRunBadge isOn={dryRun !== null} messages={messages} />}
      current="profile"
      above={
        <BackLink href={localePath(locale, "/profile")} className="mb-4 min-h-6">
          {messages.profile.title}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <section className="space-y-3 text-sm text-rock-800">
          <p>{dryRun ? texts.on : texts.off}</p>
          <DryRunSwitch isOn={dryRun !== null} messages={messages} />
        </section>
        {/* Out of the way once there is a report. */}
        <details open={groups.length === 0} className="space-y-3">
          <summary className={`${heading} min-h-6 cursor-pointer`}>{texts.stepsTitle}</summary>
          <ol className="max-w-xl space-y-1 text-sm text-rock-800">
            {steps.map(({ title, more, link }, i) => (
              <li key={title} className="flex items-baseline gap-2">
                <span aria-hidden="true" className="text-rock-600 tabular-nums">
                  {i + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  {more ? (
                    <Explained title={title} closeLabel={messages.common.close}>
                      {more.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                    </Explained>
                  ) : (
                    title
                  )}
                </div>
                {link && (
                  <ExternalLink
                    href={`${CLAUDE}${link.path}`}
                    className={`${textLink} inline-block min-h-6 shrink-0`}
                    messages={messages}
                  >
                    {link.text}
                  </ExternalLink>
                )}
              </li>
            ))}
          </ol>
        </details>
        {dryRun && (
          <section className="space-y-6">
            <div className="space-y-3">
              <h2 className={heading}>
                <Explained title={texts.report} closeLabel={messages.common.close}>
                  <p>{texts.reportHint}</p>
                </Explained>
              </h2>
              {groups.length === 0 && <p className={hint}>{texts.empty}</p>}
              {report?.wouldStop && <p className="text-sm text-alert">{texts.wouldStop}</p>}
              <div className="flex flex-wrap gap-3">
                <RefreshButton label={texts.refresh} />
                {groups.length > 0 && (
                  <CopyButton
                    text={anonymousSummary([...difficult, ...fine, ...open])}
                    next={texts.copied}
                    messages={{ ...messages.copy, button: texts.copySummary }}
                  />
                )}
              </div>
            </div>
            {groups.map(({ title, hint: explanation, files }) => (
              <section key={title} className="space-y-3">
                <h3 className="text-sm font-semibold text-rock-900">
                  <Explained title={`${title} (${files.length})`} closeLabel={messages.common.close}>
                    <p>{explanation}</p>
                  </Explained>
                </h3>
                <DryRunFiles files={files} messages={messages} />
              </section>
            ))}
          </section>
        )}
      </div>
    </AppPage>
  );
}
