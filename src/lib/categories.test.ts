import { expect, test } from "vitest";
import { CATEGORIES, CATEGORY_GROUPS } from "./categories";

test("each category is in one group", () => {
  expect(Object.values(CATEGORY_GROUPS).flat().sort()).toEqual([...CATEGORIES].sort());
});
