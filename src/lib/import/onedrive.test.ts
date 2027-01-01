import { expect, it } from "vitest";
import { oneDriveLink } from "./onedrive";

it("links to a file by its ID", () => {
  const link = "https://onedrive.live.com/?id=0123456789ABCDEF%21s12ab&cid=0123456789abcdef";
  expect(oneDriveLink("file:///0123456789abcdef/0123456789ABCDEF!s12ab")).toBe(link);
  expect(oneDriveLink("file:///0123456789abcdef/0123456789ABCDEF%21s12ab")).toBe(link);
});

it("makes no link of anything else", () => {
  for (const id of [
    "",
    "file:///drive/one",
    "file:///b!abc/01ABC",
    "javascript:alert(1)",
    "file:///0123456789abcdef/x?y=z",
  ]) {
    expect(oneDriveLink(id)).toBeNull();
  }
});
