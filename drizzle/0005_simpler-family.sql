ALTER TABLE "accounts" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ALTER COLUMN "visibility" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ALTER COLUMN "group_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "holder_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_owner" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_holder_id_users_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_holder_id_index" ON "accounts" USING btree ("holder_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_one_owner" ON "users" USING btree ("is_owner") WHERE "users"."is_owner";
--> statement-breakpoint
-- Written by hand from here: one family, so whoever signs in sees every account, and only the owner, who
-- set Pica up, changes anything.
UPDATE users SET is_owner = true WHERE id = (SELECT id FROM users ORDER BY created_at, id LIMIT 1);
--> statement-breakpoint
CREATE FUNCTION is_signed_in() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.users person WHERE person.id = current_setting('app.user_id', true))
$$;
--> statement-breakpoint
CREATE FUNCTION is_owner() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.users person WHERE person.id = current_setting('app.user_id', true) AND person.is_owner)
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION is_signed_in(), is_owner() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION is_signed_in(), is_owner() TO pica_app;
--> statement-breakpoint
DROP POLICY visible ON accounts;
--> statement-breakpoint
DROP POLICY managed ON accounts;
--> statement-breakpoint
DROP POLICY visible ON account_holders;
--> statement-breakpoint
DROP POLICY added ON account_holders;
--> statement-breakpoint
DROP POLICY removed ON account_holders;
--> statement-breakpoint
DROP POLICY managed ON changes;
--> statement-breakpoint
DROP POLICY visible ON people;
--> statement-breakpoint
DROP POLICY visible ON banks;
--> statement-breakpoint
DROP POLICY visible ON memberships;
--> statement-breakpoint
DROP POLICY visible ON users;
--> statement-breakpoint
DROP FUNCTION visible_users(), visible_people(), visible_accounts(), managed_accounts(), group_mates();
--> statement-breakpoint
REVOKE ALL ON account_holders, changes, people, memberships FROM pica_app;
--> statement-breakpoint
REVOKE UPDATE (visibility) ON accounts FROM pica_app;
--> statement-breakpoint
GRANT UPDATE (holder_id) ON accounts TO pica_app;
--> statement-breakpoint
GRANT SELECT (is_owner) ON users TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON accounts FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY visible ON banks FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY visible ON users FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY owned ON accounts FOR UPDATE TO pica_app USING ((SELECT is_owner()));
