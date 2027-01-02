import { ContentPage } from "@/app/components/ContentPage";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { LegalDe } from "./de";
import { LegalEn } from "./en";
import { LegalZh } from "./zh";

// Written here in a file per language, kept in step, like the privacy page.
const TEXTS = {
  en: { Text: LegalEn, updated: "As of January 2027" },
  zh: { Text: LegalZh, updated: "更新于 2027 年 1 月" },
  de: { Text: LegalDe, updated: "Stand: Januar 2027" },
};

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).footer.legal };
}

export default async function LegalPage() {
  const locale = await pageLocale();
  const messages = getMessages(locale);
  const { Text, updated } = TEXTS[locale];
  return (
    <ContentPage messages={messages} title={messages.footer.legal} updated={updated}>
      <Text operator={process.env.OPERATOR_NAME} />
    </ContentPage>
  );
}
