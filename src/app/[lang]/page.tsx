import { BrandHeader } from "@/app/components/BrandHeader";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";

/** Here too, or an unknown address such as "/nothing-here" has the home page's title. */
export async function generateMetadata() {
  await pageLocale();
  return {};
}

export default async function HomePage() {
  const messages = getMessages(await pageLocale());
  const { home } = messages;
  return (
    <>
      <BrandHeader messages={messages} isHome />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h2 className="mb-2 text-2xl font-bold text-rock-900">{home.title}</h2>
        <p className="leading-relaxed text-rock-700">{home.intro}</p>
        <h3 className="mt-8 mb-3 font-semibold text-rock-900">{home.stepsTitle}</h3>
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
      </main>
    </>
  );
}
