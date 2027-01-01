/** What a position invests in, so a fund for shares is shares. Keys, never shown: the names are in `src/lib/i18n/`. */
export const HOLDING_CLASSES = ["cash", "bonds", "shares", "real_estate", "commodities", "mixed", "other"] as const;
export type HoldingClass = (typeof HOLDING_CLASSES)[number];
