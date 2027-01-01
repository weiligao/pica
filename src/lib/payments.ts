import type { AccountType } from "./accounts";
import type { Category } from "./categories";
import type { Flows } from "./flows";
import type { Month, MonthlySum } from "./months";

/** What to look for. Whatever is left out doesn't matter. */
export interface PaymentFilters {
  /** Words that all have to match, see `searchWords`. */
  text?: string;
  /** Any of these, as for all lists here. */
  accountIds?: string[];
  /** IDs of the accounts' holders, or `OPEN_HOLDER`. */
  holders?: string[];
  firstDay?: string;
  lastDay?: string;
  direction?: "in" | "out";
  categories?: (Category | typeof OPEN_CATEGORY)[];
}

/** For accounts whose holder nobody has said yet. */
export const OPEN_HOLDER = "open";
/** For payments without a category. */
export const OPEN_CATEGORY = "open";
export const MAX_SEARCH_LENGTH = 100;
/** Before an account's ID, after the "#" of a link to its payments: that part is never sent, and so in no log. */
export const ACCOUNT_IN_LINK = "account=";

/** A payment's place in the list, newest first. What follows is found by it, also if an import adds some above. */
export interface PaymentPlace {
  day: string;
  statementId: string;
  /** Its place on the statement. */
  position: number;
}

interface FoundPayment extends PaymentPlace {
  id: string;
  amount: string;
  text: string;
  category: Category | null;
  isCompanyExpense: boolean;
  account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
}

/** What all payments found add up to. */
export interface PaymentSums extends Flows {
  /** How many payments don't count, as their money only moved between the accounts looked at. */
  leftOut: number;
  /** How many more don't count, as they are work expenses or their repayment. */
  companyExpenses: number;
  /** Whether some are salaries that count without the part that paid expenses back. */
  hasSalaryParts: boolean;
  months: Month[];
  /** For the chart, in the same currency. Null if a rate is missing. */
  monthly: MonthlySum[] | null;
}

/** Some of the payments found, and how many there are in all. */
export interface FoundPayments {
  total: number;
  /** Null for those that follow, as the sums stay the same. */
  sums: PaymentSums | null;
  payments: FoundPayment[];
}

/** The words of a search, each with the amount it can also mean, without its sign: "1'800" is 1800, "-45,60" is 45.60. */
export const searchWords = (text: string) =>
  text
    .split(/\s+/)
    .filter((word) => word !== "")
    .map((word) => {
      const plain = word.replace(/['’]/g, "").replace(",", ".");
      return { word, amount: /^[-−+]?(\d{1,12}(?:\.\d{1,2})?)$/.exec(plain)?.[1] ?? null };
    });
