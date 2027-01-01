/**
 * Where a browser opens a file, from the ID the connector gives it: `file:///<drive>/<item>`. Null for any other form,
 * such as a company's OneDrive, whose addresses need more than the ID.
 */
export function oneDriveLink(fileId: string): string | null {
  const [, drive, item] = /^file:\/\/\/([0-9a-f]{12,16})\/([0-9a-f]{12,16}(?:!|%21)[0-9a-z]+)$/i.exec(fileId) ?? [];
  if (!drive || !item) {
    return null;
  }
  const query = new URLSearchParams({ id: item.replaceAll("%21", "!"), cid: drive });
  return `https://onedrive.live.com/?${query.toString()}`;
}
