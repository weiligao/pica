import "server-only";
import { cache } from "react";
import { balanceAlertsFor } from "@/server/balance-alerts";
import { depositEndsToConfirm } from "@/server/deadlines";
import { toCheck } from "@/server/figures";
import { suspiciousPayments } from "@/server/suspicious";
import { contactsToDelete } from "@/server/tenancies";

/** Worked out once per visit, as the overview needs it twice. */
export const checked = cache((userId: string) => toCheck(userId));

/** How much there is under "To check". Worked out once per visit, as the menu and the overview both show it. */
export const openChecks = cache(async (userId: string): Promise<number> => {
  const [{ questions, tradeQuestions, waiting, missing }, standingOut, alerts, contacts, ends] = await Promise.all([
    checked(userId),
    suspiciousPayments(userId),
    balanceAlertsFor(userId),
    contactsToDelete(userId),
    depositEndsToConfirm(userId),
  ]);
  return (
    questions.length +
    tradeQuestions.length +
    standingOut.length +
    alerts.filter(({ isReached }) => isReached).length +
    waiting.length +
    missing.filter(({ ranges }) => ranges.some(({ isOld }) => !isOld)).length +
    contacts.length +
    ends.length
  );
});
