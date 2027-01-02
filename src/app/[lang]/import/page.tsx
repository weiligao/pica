import { redirect } from "next/navigation";
import { AutoRefresh } from "@/app/components/AutoRefresh";
import { BackLink } from "@/app/components/BackLink";
import { CopyButton } from "@/app/components/CopyButton";
import { DryRunBadge } from "@/app/components/DryRunBadge";
import { DryRunFiles } from "@/app/components/DryRunFiles";
import { DryRunSwitch } from "@/app/components/DryRunSwitch";
import { ExternalLink } from "@/app/components/ExternalLink";
import { Steady } from "@/app/components/Steady";
import { heading, hint, textLink } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { anonymousSummary, sortFiles } from "@/lib/dry-run";
import { fill, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { INBOX } from "@/lib/import/filing";
import { inboxIn } from "@/lib/import/folder-path";
import { requireUser } from "@/server/auth/page";
import { currentDryRun, dryRunReport, dryRunVersion } from "@/server/import/dry-run";
import { importFoldersNow } from "@/server/import/folders";

const CLAUDE = "https://claude.ai";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).dryRun.title };
}

/** For the owner only, like the import itself. */
export default async function ImportPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  if (!user.isOwner) {
    redirect(localePath(locale, "/settings"));
  }
  const messages = getMessages(locale);
  const texts = messages.dryRun;
  const dryRun = await currentDryRun();
  // Before the report, so that whatever comes in between is loaded later.
  const version = await dryRunVersion(user.id);
  const report = dryRun && (await dryRunReport(dryRun.id));
  const { difficult, fine, open } = sortFiles(report?.files ?? []);
  const all = [...difficult, ...fine, ...open];
  const progress = fill(texts.progress, { done: String(all.length - open.length), all: String(all.length) });
  const waiting = dryRun ? texts.empty : texts.notStarted;
  const groups = [
    { title: texts.difficult, hint: texts.difficultHint, files: difficult },
    { title: texts.fine, hint: texts.fineHint, files: fine },
    { title: texts.open, hint: texts.openHint, files: open },
  ].filter(({ files }) => files.length > 0);
  const { folder, dryRunFolder } = await importFoldersNow();
  const path = dryRunFolder ?? folder;
  const inbox = path ? inboxIn(path) : INBOX;
  const steps: { title: string; more?: string[]; link?: { path: string; text: string } }[] = [
    {
      title: texts.steps.block,
      more: [texts.blockSteps, texts.blockWhy],
      link: { path: "/customize/connectors/yours", text: texts.connectors },
    },
    { title: texts.steps.start },
    {
      title: texts.steps.run,
      more: [texts.runHow, fill(texts.runFiles, { inbox }), texts.runSetup],
      link: { path: "/code/routines", text: texts.routines },
    },
    { title: texts.steps.read, more: [texts.readHow] },
    { title: texts.steps.end, more: [...(dryRunFolder ? [] : [texts.endFiles]), texts.endBlock] },
  ];
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={texts.title}
      badge={<DryRunBadge isOn={dryRun !== null} messages={messages} />}
      current="settings"
      above={
        <BackLink href={localePath(locale, "/settings")} className="mb-4 min-h-6">
          {messages.settings.title}
        </BackLink>
      }
    >
      {version && <AutoRefresh version={version} />}
      {/* The same parts in the same place, whether a dry run is on or not. */}
      <div className="max-w-2xl space-y-8">
        <section className="space-y-3 text-sm text-rock-800">
          <p>{texts.intro}</p>
          <div role="status" className="font-medium">
            <Steady text={dryRun ? texts.on : texts.off} others={[texts.on, texts.off]} />
          </div>
          <DryRunSwitch isOn={dryRun !== null} messages={messages} />
        </section>
        <section className="space-y-3">
          <h2 className={heading}>{texts.stepsTitle}</h2>
          <ol className="space-y-3 text-sm text-rock-800">
            {steps.map(({ title, more = [], link }, i) => (
              <li key={title} className="flex items-baseline gap-2">
                <span aria-hidden="true" className="text-rock-600 tabular-nums">
                  {i + 1}.
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-medium text-rock-900">{title}</h3>
                    {link && (
                      <ExternalLink
                        href={`${CLAUDE}${link.path}`}
                        className={`${textLink} inline-block min-h-6 shrink-0`}
                        messages={messages}
                      >
                        {link.text}
                      </ExternalLink>
                    )}
                  </div>
                  {more.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="space-y-6">
          <div className="space-y-3">
            <h2 className={heading}>{texts.report}</h2>
            <p className="text-sm text-rock-800">{texts.reportHint}</p>
            <CopyButton
              text={anonymousSummary(all)}
              isDisabled={all.length === 0}
              messages={{ ...messages.copy, button: texts.copySummary }}
            />
            <p className={hint}>{texts.copyHint}</p>
            <div role="status" className="text-sm font-medium text-rock-900">
              <Steady text={all.length > 0 ? progress : waiting} others={[texts.notStarted, texts.empty, progress]} />
            </div>
            {report?.wouldStop && <p className="text-sm text-alert">{texts.wouldStop}</p>}
          </div>
          {groups.map(({ title, hint: explanation, files }) => (
            <section key={title} className="space-y-3">
              <h3 className="text-sm font-semibold text-rock-900">{`${title} (${files.length})`}</h3>
              <p className={hint}>{explanation}</p>
              <DryRunFiles files={files} messages={messages} />
            </section>
          ))}
        </section>
      </div>
    </SignedInPage>
  );
}
