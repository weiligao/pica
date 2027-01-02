import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";

/** What a way back to the page at `path` is called. Null for an address that isn't worth going back to, or isn't Pica's. */
export function pageName(path: string, messages: Messages): string | null {
  const names: Record<string, string> = {
    "/": messages.nav.home,
    "/accounts": messages.accounts.title,
    "/assets": messages.assets.title,
    "/check": messages.check.title,
    "/check/rules": messages.suspicionRules.title,
    "/company-expenses": messages.companyExpenses.title,
    "/documents": messages.documents.title,
    "/family-balances": messages.familyBalances.title,
    "/group": messages.group.title,
    "/import": messages.dryRun.title,
    "/import/setup": messages.importSetup.title,
    "/payments": messages.payments.title,
    "/profile": messages.profile.title,
    "/properties": messages.properties.title,
    "/regular": messages.regular.title,
    "/retirement": messages.forecast.title,
    "/settings": messages.settings.title,
    "/settings/pdf-passwords": messages.pdfPasswords.title,
    // Only the kind, as the address doesn't say the name.
    "/accounts/*": messages.accounts.account,
    "/accounts/*/*": messages.statement.title,
    "/documents/*": messages.documents.document,
    "/properties/*": messages.properties.property,
  };
  const pattern = path.replaceAll(/\/[\da-f-]{36}(?=\/|$)/g, "/*");
  const found = Object.entries(names).find(([known]) => localePath(messages.locale, known) === pattern);
  return found?.[1] ?? null;
}
