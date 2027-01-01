import { expect, test as base } from "@playwright/test";

/**
 * The `test` every spec uses: a request of a page to any other site is blocked and fails the test, and so
 * does an error in a page, such as a text that differs between server and browser. It covers the test's
 * own pages (`page`, `context`), not a context made with `browser.newContext()`.
 */
export const test = base.extend<{ blockThirdParties: undefined; noPageErrors: undefined }>({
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
  noPageErrors: [
    async ({ context }, run) => {
      const errors: string[] = [];
      context.on("weberror", (error) => errors.push(error.error().message));
      await run(undefined);
      expect(errors, "errors in a page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
