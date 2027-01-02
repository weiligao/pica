import type { Metadata } from "next";
import { StatusPage } from "@/app/components/StatusPage";
import { frameLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";

// Next answers 404 and adds noindex itself.
export async function generateMetadata(): Promise<Metadata> {
  return { title: getMessages(await frameLocale()).notFound.title };
}

/** In the address's language; where it names none, in English. */
export default async function NotFound() {
  const messages = getMessages(await frameLocale());
  return <StatusPage messages={messages} title={messages.notFound.title} text={messages.notFound.text} />;
}
