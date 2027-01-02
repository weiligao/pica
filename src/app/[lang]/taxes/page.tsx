import { TaxesByPerson } from "@/app/components/TaxesByPerson";
import { TaxFigures } from "@/app/components/TaxFigures";
import { TaxResidencies } from "@/app/components/TaxResidencies";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { byHolder } from "@/lib/family";
import { getMessages } from "@/lib/i18n";
import { swissToday } from "@/lib/properties";
import { taxYears } from "@/lib/taxes";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { residenciesFor, taxFiguresOf } from "@/server/taxes";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).taxes.title };
}

export default async function TaxesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { members } = await family();
  const people = byHolder(
    members.map((holder) => ({ holder })),
    user.id,
  ).flatMap(({ holder }) => holder ?? []);
  const today = swissToday();
  const years = taxYears(today);
  const residencies = await residenciesFor(user.id);
  const figures = (await Promise.all(years.map((year) => taxFiguresOf(user.id, people, year)))).flat();
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={messages.taxes.title}
      note={messages.taxes.note}
      current="taxes"
    >
      <TaxesByPerson
        people={people.map(({ id, name }) => ({
          ...{ id, name },
          views: Object.fromEntries(
            figures
              .filter((each) => each.id === id)
              .map((each) => [each.year, <TaxFigures key={each.year} figures={each} messages={messages} />]),
          ),
          residency: (
            <TaxResidencies
              key={id}
              person={{ id, name }}
              residencies={residencies.get(id) ?? []}
              today={today}
              messages={messages}
            />
          ),
        }))}
        years={years}
        messages={messages}
      />
    </SignedInPage>
  );
}
