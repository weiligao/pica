import { ContentPage } from "@/app/components/ContentPage";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { PrivacyDe } from "./de";
import { PrivacyEn } from "./en";
import { PrivacyZh } from "./zh";

// A long text, so it is written here in a file per language, kept in step, and not in the UI dictionary.
const TEXTS = {
  en: { Text: PrivacyEn, updated: "As of January 2027" },
  zh: { Text: PrivacyZh, updated: "更新于 2027 年 1 月" },
  de: { Text: PrivacyDe, updated: "Stand: Januar 2027" },
};

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).footer.privacy };
}

export default async function PrivacyPage() {
  const locale = await pageLocale();
  const messages = getMessages(locale);
  const { Text, updated } = TEXTS[locale];
  return (
    <ContentPage messages={messages} title={messages.footer.privacy} updated={updated}>
      <Text />
    </ContentPage>
  );
}
