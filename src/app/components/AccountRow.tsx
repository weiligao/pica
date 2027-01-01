import Link from "next/link";
import type { ReactNode } from "react";
import { accountLine, accountName } from "@/lib/account-text";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";

/** An account in a list, leading to its page, with its figures on the right. */
export function AccountRow({
  account,
  messages,
  children,
}: {
  account: Parameters<typeof accountLine>[0] & { id: string };
  messages: Messages;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={localePath(messages.locale, `/accounts/${account.id}`)}
        className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-4 py-3 hover:bg-rock-100"
      >
        <span className="min-w-0">
          <span className="block font-medium break-words text-rock-900">{accountName(account, messages)}</span>{" "}
          <span className="block text-sm break-words text-rock-600">{accountLine(account, messages)}</span>
        </span>
        <span className="shrink-0 text-right">{children}</span>
      </Link>
    </li>
  );
}
