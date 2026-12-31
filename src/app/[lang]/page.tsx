import { AppPage } from "@/app/components/AppPage";
import { pageLocale } from "@/app/page-locale";
import { fill, getMessages } from "@/lib/i18n";
import { requireUser } from "@/server/auth/page";

/** Here too, or an unknown address such as "/nothing-here" has the home page's title. */
export async function generateMetadata() {
  await pageLocale();
  return {};
}

export default async function HomePage() {
  const locale = await pageLocale();
  const { name } = await requireUser(locale);
  const messages = getMessages(locale);
  const { home } = messages;
  return (
    <AppPage messages={messages} title={fill(home.title, { name })} current="home">
      <p className="leading-relaxed text-rock-700">{home.intro}</p>
      <h2 className="mt-8 mb-3 font-semibold text-rock-900">{home.stepsTitle}</h2>
      <ol className="space-y-3">
        {home.steps.map((step, i) => (
          <li key={step} className="flex gap-3 rounded-md border border-rock-200 bg-surface p-4 text-rock-700">
            <span aria-hidden="true" className="font-bold text-glacier-600 tabular-nums">
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </AppPage>
  );
}
