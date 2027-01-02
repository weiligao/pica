/** What a payment was for. Keys, never shown: the names are in `src/lib/i18n/`. */
export const CATEGORIES = [
  "income",
  "pension_income",
  "investment_income",
  "rental_income",
  "groceries",
  "restaurants",
  "transport",
  "shopping",
  "leisure",
  "subscriptions",
  "travel",
  "utilities",
  "phone_internet",
  "medical",
  "insurance",
  "donations",
  "taxes",
  "authorities",
  "bank_fees",
  "cash",
  "loan_interest",
  "loan_payment",
  "property_purchase",
  "property_upkeep",
  /** Owed back, so neither income nor spending. */
  "rent_deposit",
  "investments",
  "pension_saving",
  "card_settlement",
  "own_transfer",
  "family_transfer",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Every category once, in the groups and the order a list shows them. */
export const CATEGORY_GROUPS = {
  income: ["income", "pension_income", "investment_income", "rental_income"],
  everyday: [
    "groceries",
    "restaurants",
    "shopping",
    "transport",
    "medical",
    "leisure",
    "travel",
    "subscriptions",
    "cash",
  ],
  home: [
    "utilities",
    "phone_internet",
    "property_upkeep",
    "property_purchase",
    "rent_deposit",
    "loan_interest",
    "loan_payment",
  ],
  duties: ["taxes", "insurance", "donations", "authorities", "bank_fees"],
  savings: ["pension_saving", "investments"],
  moved: ["family_transfer", "own_transfer", "card_settlement"],
} as const satisfies Record<string, readonly Category[]>;
export type CategoryGroup = keyof typeof CATEGORY_GROUPS;
