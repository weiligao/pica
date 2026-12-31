import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { siteMetadata } from "./seo";

describe("search engines", () => {
  it("are told in every page not to list it", () => {
    expect(siteMetadata("de").robots).toEqual({ index: false, follow: false });
  });

  it("are told in every other answer too", async () => {
    const rules = await nextConfig.headers?.();
    expect(rules?.find(({ source }) => source === "/(.*)")?.headers).toContainEqual({
      key: "X-Robots-Tag",
      value: "noindex, nofollow",
    });
  });
});
