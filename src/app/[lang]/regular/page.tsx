import { AssetsByPerson } from "@/app/components/AssetsByPerson";
import { RegularPayments } from "@/app/components/RegularPayments";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { byHolder } from "@/lib/family";
import { getMessages } from "@/lib/i18n";
import { requireUser } from "@/server/auth/page";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { regularFor } from "@/server/regular";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).regular.title };
}

export default async function RegularPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const found = (await regularFor(user.id)).map((each) => ({ ...each, holder: each.payment.holder }));
  const shared = { currency: await totalsCurrencyOf(user.id), rates: await latestRates(), messages };
  const people = byHolder(found, user.id);
  return (
    <SignedInPage user={user} messages={messages} title={messages.regular.title} current="regular">
      {found.length === 0 ? (
        <p className="text-rock-700">{messages.regular.empty}</p>
      ) : (
        <AssetsByPerson
          everybody={<RegularPayments found={found} hasNames={people.length > 1} {...shared} />}
          people={people.map(({ holder, accounts: own }) => ({
            id: holder?.id ?? "open",
            name: holder?.name ?? messages.accounts.holderOpenTitle,
            view: <RegularPayments found={own} hasNames={false} {...shared} />,
          }))}
          messages={messages}
        />
      )}
    </SignedInPage>
  );
}
