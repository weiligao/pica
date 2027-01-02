import { CATEGORY_GROUPS, type Category, type CategoryGroup } from "./categories";
import type { Messages } from "./i18n";

/** Every category with its name, in groups. */
export const categoryChoices = ({ categories, categoryGroups }: Messages) =>
  (Object.entries(CATEGORY_GROUPS) as [CategoryGroup, readonly Category[]][]).map(([group, keys]) => ({
    name: categoryGroups[group],
    choices: keys.map((key): [Category, string] => [key, categories[key]]),
  }));
