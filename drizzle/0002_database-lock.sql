-- The second lock on accounts (docs/ARCHITECTURE.md, "People and accounts"), written by hand. Pica reads and changes
-- them as the role `pica_app`, for the user in `app.user_id` (`asUser` in src/server/db/client.ts), and Postgres shows
-- that role only what the user may see. Without a user it shows nothing.

-- Roles belong to the whole server, so another database on it may have made this one.
DO $$ BEGIN
  CREATE ROLE pica_app NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;
--> statement-breakpoint
GRANT pica_app TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO pica_app;
--> statement-breakpoint
-- The functions run as the owner of the tables: a policy that read a table with policies would go round in circles.
CREATE FUNCTION group_mates() RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT mate.user_id
  FROM public.memberships own
  JOIN public.memberships mate ON mate.group_id = own.group_id
  WHERE own.user_id = current_setting('app.user_id', true)
$$;
--> statement-breakpoint
CREATE FUNCTION visible_accounts() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT account.id
  FROM public.accounts account
  WHERE account.user_id = current_setting('app.user_id', true)
    OR (account.visibility = 'shared' AND account.user_id IN (SELECT public.group_mates()))
    OR account.id IN (
      SELECT holder.account_id
      FROM public.account_holders holder
      JOIN public.people person ON person.id = holder.person_id
      WHERE person.user_id = current_setting('app.user_id', true)
    )
$$;
--> statement-breakpoint
CREATE FUNCTION visible_people() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT person.id
  FROM public.people person
  WHERE person.added_by = current_setting('app.user_id', true)
    OR person.user_id IN (SELECT public.group_mates())
    OR person.id IN (
      SELECT holder.person_id
      FROM public.account_holders holder
      WHERE holder.account_id IN (SELECT public.visible_accounts())
    )
$$;
--> statement-breakpoint
-- Whose name may be shown: visible people, and who changed a visible account.
CREATE FUNCTION visible_users() RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT person.user_id
  FROM public.people person
  WHERE person.user_id IS NOT NULL AND person.id IN (SELECT public.visible_people())
  UNION
  SELECT change.user_id
  FROM public.changes change
  WHERE change.user_id IS NOT NULL AND change.account_id IN (SELECT public.visible_accounts())
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION group_mates(), visible_accounts(), visible_people(), visible_users() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION group_mates(), visible_accounts(), visible_people(), visible_users() TO pica_app;
--> statement-breakpoint
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE account_holders ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE changes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE banks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Only what src/server/accounts.ts needs. The log can't be changed, and nothing about signing in can be read.
GRANT SELECT, UPDATE (name, type, visibility) ON accounts TO pica_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON account_holders TO pica_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON changes TO pica_app;
--> statement-breakpoint
GRANT SELECT ON people, banks, memberships TO pica_app;
--> statement-breakpoint
GRANT SELECT (id, name) ON users TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON accounts TO pica_app USING (id IN (SELECT visible_accounts()));
--> statement-breakpoint
CREATE POLICY visible ON account_holders TO pica_app
  USING (account_id IN (SELECT visible_accounts()))
  WITH CHECK (account_id IN (SELECT visible_accounts()) AND person_id IN (SELECT visible_people()));
--> statement-breakpoint
CREATE POLICY visible ON changes TO pica_app
  USING (account_id IN (SELECT visible_accounts()))
  WITH CHECK (account_id IN (SELECT visible_accounts()) AND user_id = current_setting('app.user_id', true));
--> statement-breakpoint
CREATE POLICY visible ON people TO pica_app USING (id IN (SELECT visible_people()));
--> statement-breakpoint
CREATE POLICY visible ON banks TO pica_app
  USING (id IN (SELECT bank_id FROM accounts WHERE accounts.id IN (SELECT visible_accounts())));
--> statement-breakpoint
CREATE POLICY visible ON memberships TO pica_app USING (user_id IN (SELECT group_mates()));
--> statement-breakpoint
CREATE POLICY visible ON users TO pica_app USING (id IN (SELECT visible_users()));
