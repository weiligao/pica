import type { Messages } from "@/lib/i18n";
import { MAX_NAME_LENGTH } from "@/lib/accounts";
import { MAX_EMAIL_LENGTH, MAX_PHONE_LENGTH, type TenancyDetails } from "@/lib/tenancies";
import { field, fieldLabel, hint } from "./styles";

/** Who rents, how to reach them, and from when to when. An empty text is null. */
export function TenancyFields({
  value,
  onChange,
  messages: m,
}: {
  value: TenancyDetails;
  onChange: (part: Partial<TenancyDetails>) => void;
  messages: Messages;
}) {
  const texts = m.tenancies;
  const optional = (text: string) => (text.trim() === "" ? null : text);
  return (
    <>
      <div className="space-y-1">
        <label className={fieldLabel}>
          <span className="block">{texts.name}</span>
          <input
            className={field}
            value={value.name}
            onChange={(event) => onChange({ name: event.target.value })}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            required
          />
        </label>
        <p className={hint}>{texts.nameHint}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
          <span className="block">{texts.phone}</span>
          <input
            type="tel"
            className={field}
            value={value.phone ?? ""}
            onChange={(event) => onChange({ phone: optional(event.target.value) })}
            maxLength={MAX_PHONE_LENGTH}
            autoComplete="off"
          />
        </label>
        <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
          <span className="block">{texts.email}</span>
          <input
            type="email"
            className={field}
            value={value.email ?? ""}
            onChange={(event) => onChange({ email: optional(event.target.value) })}
            maxLength={MAX_EMAIL_LENGTH}
            autoComplete="off"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
          <span className="block">{texts.firstDay}</span>
          <input
            type="date"
            className={field}
            value={value.firstDay}
            onChange={(event) => onChange({ firstDay: event.target.value })}
            required
          />
        </label>
        <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
          <span className="block">{texts.lastDay}</span>
          <input
            type="date"
            className={field}
            value={value.lastDay ?? ""}
            onChange={(event) => onChange({ lastDay: optional(event.target.value) })}
          />
        </label>
      </div>
    </>
  );
}
