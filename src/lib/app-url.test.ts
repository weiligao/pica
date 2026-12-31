import { describe, expect, it } from "vitest";
import { appUrl } from "./app-url";

describe("appUrl", () => {
  it("is the address that was set, without a slash at the end", () => {
    expect(appUrl({ APP_URL: "https://pica.example/", VERCEL_PROJECT_PRODUCTION_URL: "other.example" })).toBe(
      "https://pica.example",
    );
  });

  it("is Vercel's address of the project when none was set", () => {
    expect(appUrl({ VERCEL_PROJECT_PRODUCTION_URL: "pica.example" })).toBe("https://pica.example");
  });

  it("is this machine during development", () => {
    expect(appUrl({})).toBe("http://localhost:3000");
  });
});
