-- Written by hand: being named as a holder gives no access anymore. The user an account came from manages it; others
-- only see it while it is shared, without its change log.
CREATE OR REPLACE FUNCTION visible_accounts() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT account.id
  FROM public.accounts account
  WHERE account.user_id = current_setting('app.user_id', true)
    OR (account.visibility = 'shared' AND account.user_id IN (SELECT public.group_mates()))
$$;
--> statement-breakpoint
CREATE FUNCTION managed_accounts() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT account.id
  FROM public.accounts account
  WHERE account.user_id = current_setting('app.user_id', true)
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION managed_accounts() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION managed_accounts() TO pica_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION visible_users() RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT person.user_id
  FROM public.people person
  WHERE person.user_id IS NOT NULL AND person.id IN (SELECT public.visible_people())
  UNION
  SELECT change.user_id
  FROM public.changes change
  WHERE change.user_id IS NOT NULL AND change.account_id IN (SELECT public.managed_accounts())
$$;
--> statement-breakpoint
DROP POLICY visible ON accounts;
--> statement-breakpoint
CREATE POLICY visible ON accounts FOR SELECT TO pica_app USING (id IN (SELECT visible_accounts()));
--> statement-breakpoint
CREATE POLICY managed ON accounts FOR UPDATE TO pica_app USING (id IN (SELECT managed_accounts()));
--> statement-breakpoint
DROP POLICY visible ON account_holders;
--> statement-breakpoint
CREATE POLICY visible ON account_holders FOR SELECT TO pica_app USING (account_id IN (SELECT visible_accounts()));
--> statement-breakpoint
CREATE POLICY added ON account_holders FOR INSERT TO pica_app
  WITH CHECK (account_id IN (SELECT managed_accounts()) AND person_id IN (SELECT visible_people()));
--> statement-breakpoint
CREATE POLICY removed ON account_holders FOR DELETE TO pica_app USING (account_id IN (SELECT managed_accounts()));
--> statement-breakpoint
DROP POLICY visible ON changes;
--> statement-breakpoint
CREATE POLICY managed ON changes TO pica_app
  USING (account_id IN (SELECT managed_accounts()))
  WITH CHECK (account_id IN (SELECT managed_accounts()) AND user_id = current_setting('app.user_id', true));
