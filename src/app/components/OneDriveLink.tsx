import type { Messages } from "@/lib/i18n";
import { oneDriveLink } from "@/lib/import/onedrive";
import { ExternalLink } from "./ExternalLink";

/** Opens a file's original. Nothing if its ID gives no address. */
export function OneDriveLink({ fileId, messages }: { fileId: string; messages: Messages }) {
  const href = oneDriveLink(fileId);
  return (
    href && (
      <ExternalLink href={href} messages={messages}>
        {messages.documents.open}
      </ExternalLink>
    )
  );
}
