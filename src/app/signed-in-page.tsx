import { Suspense, type ComponentProps } from "react";
import { fill } from "@/lib/i18n";
import type { SessionUser } from "@/server/auth/session";
import { openChecks } from "@/server/checks";
import { AppPage } from "./components/AppPage";
import type { MenuPage } from "./components/menu-pages";

async function CheckCount({ userId, label }: { userId: string; label: string }) {
  const count = await openChecks(userId);
  return (
    count > 0 && (
      <span className="rounded-full bg-accent px-1.5 text-xs leading-5 font-semibold text-white tabular-nums">
        <span aria-hidden="true">{count}</span>
        <span className="sr-only">{fill(label, { count: String(count) })}</span>
      </span>
    )
  );
}

/** A page for who is signed in: `AppPage` with the menu, which also says how much there is to check. */
export function SignedInPage({
  user,
  ...page
}: Omit<ComponentProps<typeof AppPage>, "checkCount"> & { user: SessionUser; current: MenuPage }) {
  return (
    <AppPage
      {...page}
      // The page doesn't wait for it.
      checkCount={
        <Suspense fallback={null}>
          <CheckCount userId={user.id} label={page.messages.nav.openChecks} />
        </Suspense>
      }
    />
  );
}
