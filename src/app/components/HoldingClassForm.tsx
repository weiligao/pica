"use client";

import { HOLDING_CLASSES, type HoldingClass } from "@/lib/holdings";
import { fill, type Messages } from "@/lib/i18n";
import { ChoiceForm } from "./ChoiceForm";
import { hint } from "./styles";
import { send } from "./useAction";

/** What a security invests in; a click on it opens the field to change it. */
export function HoldingClassForm({
  holding,
  messages,
}: {
  holding: { id: string; name: string; class: HoldingClass };
  messages: Messages;
}) {
  const { holdings: texts } = messages;
  const { name } = holding;
  return (
    <ChoiceForm
      value={holding.class}
      groups={[{ choices: HOLDING_CLASSES.map((key) => [key, texts.classes[key]]) }]}
      label={texts.class}
      change={fill(texts.changeClass, { name })}
      save={async (wanted) => {
        await send("PATCH", `/api/holdings/${holding.id}`, { class: wanted });
        return fill(texts.classSaved, { name });
      }}
      messages={messages}
    >
      <p className={hint}>{texts.classHint}</p>
    </ChoiceForm>
  );
}
