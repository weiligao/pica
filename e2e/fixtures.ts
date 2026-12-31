import { expect, test as base } from "@playwright/test";

/**
 * The `test` every spec uses: a request of a page to any other site is blocked and fails the test. It covers the test's
 * own pages (`page`, `context`), not a context made with `browser.newContext()`.
 */
export const test = base.extend<{ blockThirdParties: undefined }>({
  // Its own address for each test, or they would use up each other's rate limit.
  extraHTTPHeaders: async ({}, run) => run({ "x-forwarded-for": `test-${crypto.randomUUID()}` }),
  blockThirdParties: [
    async ({ context }, run) => {
      const thirdParty: string[] = [];
      await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
        thirdParty.push(route.request().url());
        return route.abort();
      });
      await run(undefined);
      expect(thirdParty, "requests to third parties").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
