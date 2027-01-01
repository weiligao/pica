-- The user the app signs in to Postgres with (docs/ARCHITECTURE.md, "Data storage"), written by hand. It may do what
-- signing in, imports and exchange rates need, and become `pica_app` for everything about accounts. It owns nothing, so
-- it can't change tables, or switch off a policy or the import log's trigger. Only migrations run as the owner.

-- Without a password nobody can sign in with it: that is set by hand ("Database user" there). Roles belong to the whole server, so
-- another database on it may have made this one. NOINHERIT: it has pica_app's rights only after becoming it.
DO $$ BEGIN
  CREATE ROLE pica_web NOLOGIN NOINHERIT;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;
--> statement-breakpoint
GRANT pica_app TO pica_web;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO pica_web;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON users, passkeys, sessions, invitations, ceremonies, uploads, rate_limits TO pica_web;
--> statement-breakpoint
GRANT UPDATE (recovery_code_hash, totals_currency) ON users TO pica_web;
--> statement-breakpoint
GRANT UPDATE (counter) ON passkeys TO pica_web;
--> statement-breakpoint
GRANT UPDATE (expires_at) ON sessions TO pica_web;
--> statement-breakpoint
GRANT UPDATE (count) ON rate_limits TO pica_web;
--> statement-breakpoint
GRANT SELECT, INSERT ON exchange_rates TO pica_web;
--> statement-breakpoint
-- The other tables it uses have no row-level security: nothing in them is about accounts.
CREATE POLICY signing_in ON users FOR SELECT TO pica_web USING (true);
--> statement-breakpoint
CREATE POLICY signing_up ON users FOR INSERT TO pica_web WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY own_ways_in ON users FOR UPDATE TO pica_web USING (true);
--> statement-breakpoint
-- Without the owner, nobody could manage Pica anymore.
CREATE POLICY not_the_owner ON users FOR DELETE TO pica_web USING (NOT is_owner);
