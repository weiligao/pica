/** Whom to reach about a property: who manages it, and who finds tenants for it. */
export const CONTACT_ROLES = ["manager", "tenant_finder"] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];
export const MAX_CONTACTS = 20;

export interface ContactDetails {
  role: ContactRole;
  name: string;
  phone: string | null;
  email: string | null;
}
export type Contact = ContactDetails & { id: string };
