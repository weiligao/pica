import { z } from "zod";

/** What the routes for planned repayments take: a day that can be one, and a figure above zero. */
export const day = z.iso.date().refine((value) => value >= "1950-01-01" && value < "2200-01-01");
export const positive = (format: RegExp) =>
  z
    .string()
    .regex(format)
    .refine((value) => /[1-9]/.test(value));
export const amount = positive(/^\d{1,12}(\.\d{1,2})?$/);
