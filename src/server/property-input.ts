/** What the routes for properties accept. */
import "server-only";
import { z } from "zod";
import { MAX_NAME_LENGTH } from "@/lib/accounts";
import {
  MAX_ADDRESS_LENGTH,
  MAX_OWNERS,
  problemWith,
  PROPERTY_COUNTRIES,
  PROPERTY_KINDS,
  swissToday,
} from "@/lib/properties";

const name = z.string().trim().min(1).max(MAX_NAME_LENGTH);

/** Up to today: what comes later isn't known yet. */
export const pastDay = z.iso.date().refine((day) => day <= swissToday());

export const chosenPerson = z.union([
  z.strictObject({ user: z.string().min(1).max(100) }),
  z.strictObject({ coOwner: z.uuid() }),
  z.strictObject({ name, isFamily: z.boolean() }),
]);

const part = z.int().min(1).max(1_000_000);
export const chosenShares = z
  .array(z.strictObject({ owner: chosenPerson.nullable(), numerator: part, denominator: part }))
  .min(1)
  .max(MAX_OWNERS)
  .refine((shares) => problemWith(shares) === null);

export const propertyDetails = z.strictObject({
  name,
  kind: z.enum(PROPERTY_KINDS),
  country: z.enum(PROPERTY_COUNTRIES),
  address: z
    .string()
    .trim()
    .max(MAX_ADDRESS_LENGTH)
    .transform((address) => address || null)
    .nullable(),
});
