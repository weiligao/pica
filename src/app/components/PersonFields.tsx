import type { Messages } from "@/lib/i18n";
import { MAX_EMAIL_LENGTH, MAX_PHONE_LENGTH } from "@/lib/tenancies";
import { field, fieldLabel, textLink } from "./styles";

interface Reach {
  phone: string | null;
  email: string | null;
}

/** An empty text is null. */
export const optional = (text: string) => (text.trim() === "" ? null : text);

/** How to reach somebody outside the family. */
export function ReachFields({
  value,
  onChange,
  messages: { tenancies: texts },
}: {
  value: Reach;
  onChange: (part: Partial<Reach>) => void;
  messages: Messages;
}) {
  return (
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
  );
}

/** Links to call or write. Nothing without phone and e-mail. */
export const ReachLinks = ({ phone, email }: Reach) =>
  (phone ?? email) && (
    <p className="flex flex-wrap gap-x-4">
      {phone && (
        <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={`${textLink} inline-block min-h-6`}>
          {phone}
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} className={`${textLink} inline-block min-h-6 min-w-0 break-all`}>
          {email}
        </a>
      )}
    </p>
  );
