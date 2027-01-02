/** What the routes for contacts accept. */
import "server-only";
import { z } from "zod";
import { CONTACT_ROLES } from "@/lib/contacts";
import { personFields } from "@/server/tenancy-input";

export const contactDetails = z.strictObject({ role: z.enum(CONTACT_ROLES), ...personFields });
