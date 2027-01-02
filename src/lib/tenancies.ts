/** Who rents a property, what they pay, and their deposit. */
import { fromCents, toCents } from "./import/amounts";
import { latestUpTo } from "./properties";

export const MAX_PHONE_LENGTH = 40;
export const MAX_EMAIL_LENGTH = 200;
/** Properties that one tenancy can have. */
export const MAX_RENTED = 20;

export interface TenancyDetails {
  name: string;
  phone: string | null;
  email: string | null;
  firstDay: string;
  lastDay: string | null;
}

/** A month, in the property's currency. */
export interface Rent {
  propertyId: string;
  net: string;
  additionalCosts: string | null;
  /** An index rent: the month whose price index the net rent is based on. Otherwise null. */
  indexMonth: string | null;
}
type RentFrom = Rent & { firstDay: string };

/** What was agreed, and what is known of the account it is on. */
export interface Deposit {
  agreed: string;
  bank: string | null;
  isTenants: boolean;
  paidOn: string | null;
  returnedOn: string | null;
  balance: string | null;
  balanceDay: string | null;
}

export interface Tenancy extends TenancyDetails {
  id: string;
  /** Newest first. Each property has at least one. */
  rents: RentFrom[];
  deposit: Deposit | null;
}

export const isOver = ({ lastDay }: { lastDay: string | null }, today: string) => lastDay !== null && lastDay < today;

/** What counts on a day for each of its properties; before its first rent, that one. In the order of `propertyIds`. */
export const rentsOn = ({ rents }: Pick<Tenancy, "rents">, day: string, propertyIds: string[]): RentFrom[] =>
  propertyIds.flatMap((id) => {
    const own = rents.filter(({ propertyId }) => propertyId === id);
    return latestUpTo(own, day, ({ firstDay }) => firstDay) ?? own.at(-1) ?? [];
  });

/** Net rent and additional costs of all together. */
export const totalRent = (rents: Rent[]) =>
  fromCents(
    rents.reduce((sum, { net, additionalCosts }) => sum + toCents(net) + toCents(additionalCosts ?? "0.00"), BigInt(0)),
  );

/** What is wrong with a deposit: it wasn't paid, less is there than agreed, or the tenancy is over and it is still there. */
export function depositProblem(deposit: Deposit, isTenancyOver: boolean) {
  const { agreed, paidOn, returnedOn, balance } = deposit;
  if (returnedOn !== null) {
    return null;
  }
  if (paidOn === null) {
    return "unpaid";
  }
  if (isTenancyOver) {
    return "notReturned";
  }
  return balance !== null && toCents(balance) < toCents(agreed) ? "short" : null;
}
