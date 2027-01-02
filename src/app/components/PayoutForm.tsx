"use client";

import { fill, type Messages } from "@/lib/i18n";
import { ChoiceForm } from "./ChoiceForm";
import { hint } from "./styles";
import { send } from "./useAction";

/** Whether an account pays a pension or a capital at retirement; a click on it opens the field to change it. */
export function PayoutForm({
  account,
  name,
  messages,
}: {
  account: { id: string; takesCapital: boolean };
  name: string;
  messages: Messages;
}) {
  const texts = messages.forecast.payout;
  return (
    <ChoiceForm
      value={account.takesCapital ? "capital" : "pension"}
      groups={[
        {
          choices: [
            ["pension", texts.pension],
            ["capital", texts.capital],
          ],
        },
      ]}
      label={texts.label}
      change={fill(texts.change, { name })}
      save={async (wanted) => {
        await send("PATCH", `/api/accounts/${account.id}`, { takesCapital: wanted === "capital" });
        return texts.saved;
      }}
      messages={messages}
    >
      <p className={hint}>{texts.hint}</p>
    </ChoiceForm>
  );
}
