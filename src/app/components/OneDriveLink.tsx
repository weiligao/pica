import type { Messages } from "@/lib/i18n";
import { oneDriveLink } from "@/lib/import/onedrive";
import { ExternalLink } from "./ExternalLink";
import { secondaryButton } from "./styles";

/** Opens a file's original. Nothing if its ID gives no address. */
export function OneDriveLink({
  fileId,
  isButton = false,
  messages,
}: {
  fileId: string;
  /** Where opening it is what to do next. */
  isButton?: boolean;
  messages: Messages;
}) {
  const href = oneDriveLink(fileId);
  return (
    href && (
      <ExternalLink href={href} className={isButton ? secondaryButton : undefined} messages={messages}>
        {messages.documents.open}
      </ExternalLink>
    )
  );
}
