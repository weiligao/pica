ALTER TABLE "banks" ADD COLUMN "website" text;--> statement-breakpoint
ALTER TABLE "banks" ADD CONSTRAINT "banks_website_https" CHECK ("banks"."website" LIKE 'https://%');--> statement-breakpoint
-- Written by hand from here: everybody in the family types it in, like an account's name.
GRANT UPDATE (website) ON banks TO pica_app;
--> statement-breakpoint
CREATE POLICY changed ON banks FOR UPDATE TO pica_app USING ((SELECT is_signed_in()));
