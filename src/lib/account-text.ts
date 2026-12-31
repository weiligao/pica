import type { AccountDetails } from "./accounts";
import type { Messages } from "./i18n";

/** The name somebody chose, or the type's. */
export const accountName = ({ name, type }: Pick<AccountDetails, "name" | "type">, { accountTypes }: Messages) =>
  name ?? accountTypes[type];

/** The line that tells accounts with the same name apart. The type is only needed once a chosen name replaces it. */
export const accountLine = (
  account: Pick<AccountDetails, "name" | "type"> & { bank: string; lastDigits: string; currency: string },
  { accountTypes }: Messages,
) =>
  [
    ...(account.name ? [accountTypes[account.type]] : []),
    `${account.bank} ·· ${account.lastDigits}`,
    account.currency,
  ].join(" · ");
