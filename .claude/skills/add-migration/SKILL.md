---
name: add-migration
description: Change Pica's database schema with a Drizzle Kit migration. Use when adding, changing or dropping a table, column or index in src/server/db/schema.ts, when a change needs new stored data, or when asked about migrations, expand and contract, or drizzle-kit.
---

# Add a migration

Every table has an ID that never changes and means nothing; names are only text to show (AGENTS.md, "Rules").

Production is migrated by `release.yml` before each deploy, while the previous version still serves. Every migration must keep that version working.

## 1. Plan expand and contract

- **Adding** (a table, a nullable column, an index): one PR.
- **Renaming, retyping, making a column required, or dropping one that code reads:** split it. Expand (add the new shape, write both), deploy, then contract (stop reading the old, drop it) in a later PR.
- **Dropping:** only once no deployed code reads or writes it. Search `src/` and `scripts/` for the column, and check that no query selects every column of the table (`db.select().from(table)`): the running version would ask for a column that's gone.

## 2. Write it

1. Edit `src/server/db/schema.ts`.
2. `npm run db:generate -- --name <what-it-does>`: writes `drizzle/<nnnn>_<name>.sql` and its snapshot.
3. Read the SQL.
4. `npx prettier --write drizzle/meta/` (the generated JSON isn't formatted).
5. A table with anything about accounts needs row-level security, a policy and a grant for the role `pica_app`, in the same migration, as in `drizzle/0002_database-lock.sql`. Drizzle Kit doesn't write them: add them by hand, and a case to `src/server/db/lock.test.ts`. What the app reads or writes outside `asUser` needs a grant for `pica_web`, as in `drizzle/0016_web-user.sql`, and a line in `src/server/db/web-user.test.ts`.
6. A table or column that people change by hand belongs in the change history: a trigger `log_change` as in `drizzle/0049_change-log.sql`, its name in `src/lib/changes.ts` and its text in `src/lib/i18n/`. `src/server/db/change-log.test.ts` fails without.
7. If it changes rows that are there (fills or drops a column, adds rows to an existing table, drops or renames a table), say so in a comment line of its SQL: `-- Changes: payments.text, absences`. Name columns rather than whole tables, so that the rest is still compared. Production refuses a change that isn't named. Then this line may still be added to the migration, as nothing was applied.
8. Update "Data storage" in `docs/ARCHITECTURE.md` when a table or column changes meaning.

Once a migration is on `main`, never edit or regenerate it: add a new one.

**If another PR's migration is merged first,** merge `main`, delete your own migration with its snapshot, and generate it again, with what you added by hand. Drizzle silently skips a migration whose timestamp is older than that of the last one applied.

## 3. Never

- Migrating production yourself, with `migrate.mjs` or `drizzle-kit push`: only `release.yml` does, and push is denied.
- Reading `.env*` to find a database URL.

## 4. Check

- `npm run test:coverage`: the PGlite tests apply every migration.
- After pushing: the `migrations` CI job (schema matches, applies from scratch). Nothing tries it on existing data yet: for a migration that changes data, write a PGlite test with rows from before it.
- The `verify-change` skill for the rest.
