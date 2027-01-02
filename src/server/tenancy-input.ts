/** What the routes for tenancies accept. */
import "server-only";
import { z } from "zod";
import { MAX_NAME_LENGTH } from "@/lib/accounts";
import { AMOUNT_FORMAT, toCents } from "@/lib/import/amounts";
import { MONTH_FORMAT } from "@/lib/price-indexes";
import { swissToday } from "@/lib/properties";
import { MAX_EMAIL_LENGTH, MAX_PHONE_LENGTH, MAX_RENTED } from "@/lib/tenancies";
import { pastDay } from "@/server/property-input";

const amount = z.string().regex(AMOUNT_FORMAT).regex(/^\d/);
const aboveZero = amount.refine((value) => toCents(value) > BigInt(0));

/** One that has begun. */
const indexMonth = z
  .string()
  .regex(MONTH_FORMAT)
  .refine((month) => month <= swissToday().slice(0, 7));

/** Somebody outside the family, and how to reach them. */
export const personFields = {
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  // Only what a phone can dial, as the page links to it.
  phone: z
    .string()
    .trim()
    .max(MAX_PHONE_LENGTH)
    .regex(/^\+?[\d\s()/.-]*\d$/)
    .nullable(),
  email: z.email().max(MAX_EMAIL_LENGTH).nullable(),
};
const details = z.strictObject({
  ...personFields,
  firstDay: z.iso.date(),
  lastDay: z.iso.date().nullable(),
});
const isInOrder = ({ firstDay, lastDay }: { firstDay: string; lastDay: string | null }) =>
  lastDay === null || firstDay <= lastDay;

export const chosenRents = z
  .array(
    z.strictObject({
      propertyId: z.uuid(),
      net: amount,
      additionalCosts: aboveZero.nullable(),
      indexMonth: indexMonth.nullable(),
    }),
  )
  .min(1)
  .max(MAX_RENTED)
  .refine((rents) => new Set(rents.map(({ propertyId }) => propertyId)).size === rents.length);

export const tenancyDetails = details.refine(isInOrder);
export const newTenancy = details.extend({ rents: chosenRents }).refine(isInOrder);

export const depositInput = z
  .strictObject({
    agreed: aboveZero,
    bank: z
      .string()
      .trim()
      .max(MAX_NAME_LENGTH)
      .transform((bank) => bank || null)
      .nullable(),
    isTenants: z.boolean(),
    paidOn: pastDay.nullable(),
    returnedOn: pastDay.nullable(),
    balance: amount.nullable(),
    balanceDay: pastDay.nullable(),
  })
  .refine(({ balance, balanceDay }) => (balance === null) === (balanceDay === null))
  .refine(({ paidOn, returnedOn }) => returnedOn === null || (paidOn !== null && paidOn <= returnedOn));
