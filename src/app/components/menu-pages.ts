/** The menu: every page with a place of its own, once, in groups. Any other page belongs to one of them. */
export const MENU = [
  { group: null, pages: ["home", "check", "deadlines"] },
  { group: "wealth", pages: ["accounts", "assets", "properties", "retirement"] },
  { group: "flows", pages: ["payments", "regular", "familyBalances", "companyExpenses"] },
  { group: "files", pages: ["documents", "taxes"] },
  { group: "app", pages: ["changes", "settings", "profile"] },
] as const;

export type MenuPage = (typeof MENU)[number]["pages"][number];

export const MENU_PATHS: Record<MenuPage, string> = {
  home: "/",
  check: "/check",
  deadlines: "/deadlines",
  accounts: "/accounts",
  assets: "/assets",
  properties: "/properties",
  retirement: "/retirement",
  payments: "/payments",
  regular: "/regular",
  familyBalances: "/family-balances",
  companyExpenses: "/company-expenses",
  documents: "/documents",
  taxes: "/taxes",
  changes: "/changes",
  settings: "/settings",
  profile: "/profile",
};
