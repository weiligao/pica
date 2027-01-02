import { localePath, type Locale } from "./i18n/locale";

/** Where a payment is on its statement's page: the part after "#", which is never sent, and so in no log. */
export const paymentAnchor = (id: string) => `payment-${id}`;

/** Leads to a payment on its statement, where its category can be changed. */
export const paymentPath = (locale: Locale, accountId: string, statementId: string, id: string) =>
  `${localePath(locale, `/accounts/${accountId}/${statementId}`)}#${paymentAnchor(id)}`;
