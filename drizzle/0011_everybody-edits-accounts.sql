-- Everybody in the family may change an account's name, type and holder (the columns granted in 0002 and 0005), not
-- only the owner.
DROP POLICY owned ON accounts;
--> statement-breakpoint
CREATE POLICY changed ON accounts FOR UPDATE TO pica_app USING ((SELECT is_signed_in()));
