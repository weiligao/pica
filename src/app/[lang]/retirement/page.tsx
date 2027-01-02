import { AppPage } from "@/app/components/AppPage";
import { AssetsByPerson } from "@/app/components/AssetsByPerson";
import { BackLink } from "@/app/components/BackLink";
import { FamilyRetirement, ForecastAssumptions, PersonRetirement } from "@/app/components/RetirementForecast";
import { hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { byHolder } from "@/lib/family";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { swissToday } from "@/lib/properties";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { assumptionsFor, retirementOf } from "@/server/retirement";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).forecast.title };
}

export default async function RetirementPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { forecast: texts, nav } = messages;
  const { members } = await family();
  const inOrder = byHolder(
    members.map((holder) => ({ holder })),
    user.id,
  ).flatMap(({ holder }) => holder ?? []);
  const shared = {
    currency: await totalsCurrencyOf(user.id),
    assumptions: await assumptionsFor(user.id),
    year: Number(swissToday().slice(0, 4)),
    messages,
  };
  const people = await retirementOf(user.id, inOrder, shared.currency, await latestRates(), shared.year);
  const isOpen = (await accountsFor(user.id)).some(({ holder, balance }) => holder === null && balance !== null);
  const views = people.map((person) => ({
    id: person.id,
    name: person.name,
    view: <PersonRetirement key={person.id} person={person} {...shared} />,
  }));
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      note={texts.intro}
      current="home"
      above={
        <BackLink href={localePath(locale, "/")} className="mb-4 min-h-6">
          {nav.home}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <AssetsByPerson
          everybody={views.length === 1 ? views[0]?.view : <FamilyRetirement people={people} {...shared} />}
          people={views}
          messages={messages}
        />
        {isOpen && <p className={hint}>{texts.openAccounts}</p>}
        <ForecastAssumptions assumptions={shared.assumptions} messages={messages} />
      </div>
    </AppPage>
  );
}
