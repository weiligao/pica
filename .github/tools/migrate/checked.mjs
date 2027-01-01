import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";

const rowsOf = async (db, query) => (await db.execute(sql.raw(query))).rows;
const quoted = (name) => `"${name.replaceAll('"', '""')}"`;

/** The tables in `public` with their columns. */
async function tablesOf(db) {
  const rows = await rowsOf(
    db,
    `SELECT relname AS "table", attname AS "column" FROM pg_class JOIN pg_attribute ON attrelid = pg_class.oid
     WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND attnum > 0 AND NOT attisdropped
     ORDER BY relname, attnum`,
  );
  const tables = new Map();
  for (const { table, column } of rows) {
    tables.set(table, [...(tables.get(table) ?? []), column]);
  }
  return tables;
}

/** When the newest applied migration was made; 0 on an empty database. */
async function lastApplied(db) {
  const [{ log }] = await rowsOf(db, "SELECT to_regclass('drizzle.__drizzle_migrations')::text AS log");
  const [last] = log ? await rowsOf(db, `SELECT max(created_at) AS at FROM ${log}`) : [];
  return Number(last?.at ?? 0);
}

/** What a migration says it changes, in lines such as `-- Changes: flags, documents.folder`. */
const declaredIn = (migrations) =>
  new Set(
    migrations
      .flatMap((migration) => migration.sql)
      .flatMap((statement) => [...statement.matchAll(/^-- Changes: (.+)$/gm)])
      .flatMap(([, list]) => list.split(",").map((name) => name.trim())),
  );

/** Tables, or columns, whose rows aren't what they were, and that no migration mentions. */
async function changedIn(db, before, declared) {
  const after = await tablesOf(db);
  const changed = [];
  for (const [table, columns] of before) {
    if (declared.has(table)) {
      continue;
    }
    const expected = columns.filter((column) => !declared.has(`${table}.${column}`));
    const gone = expected.filter((column) => !after.get(table)?.includes(column));
    if (gone.length > 0) {
      changed.push(...(after.has(table) ? gone.map((column) => `${table}.${column}`) : [table]));
      continue;
    }
    // As text, so that it works for every type. `1` so that rows count even if every column may change.
    const list = ["1", ...expected.map((column) => `${quoted(column)}::text`)].join(", ");
    const [old, now] = [`pg_temp.${quoted(`before_${table}`)}`, `public.${quoted(table)}`].map(
      (from) => `SELECT ${list} FROM ${from}`,
    );
    const [{ differs }] = await rowsOf(
      db,
      `SELECT EXISTS ((${old} EXCEPT ALL ${now}) UNION ALL (${now} EXCEPT ALL ${old})) AS differs`,
    );
    if (differs) {
      changed.push(table);
    }
  }
  return changed;
}

/** A migration changed data without saying so. Only names of tables and columns: everybody can read the log. */
export class UndeclaredChange extends Error {}

/**
 * Applies the migrations a database doesn't have yet, all or none. Before they are saved, every row that was there is
 * compared with what it was: a mistake can damage data without an error. Returns how many were applied.
 */
export async function migrateChecked(db, migrationsFolder) {
  const last = await lastApplied(db);
  const migrations = readMigrationFiles({ migrationsFolder });
  const pending = migrations.filter(({ folderMillis }) => folderMillis > last);
  if (pending.length === 0) {
    return 0;
  }
  await db.transaction(async (tx) => {
    const before = await tablesOf(tx);
    // Nobody can write in between, which would look like the migration's doing. Fails rather than waits for long.
    await tx.execute(sql`SET LOCAL lock_timeout = '30s'`);
    if (before.size > 0) {
      const names = [...before.keys()].map((table) => `public.${quoted(table)}`);
      await tx.execute(sql.raw(`LOCK TABLE ${names.join(", ")} IN ACCESS EXCLUSIVE MODE`));
    }
    for (const table of before.keys()) {
      await tx.execute(
        sql.raw(
          `CREATE TEMP TABLE ${quoted(`before_${table}`)} ON COMMIT DROP AS SELECT * FROM public.${quoted(table)}`,
        ),
      );
    }
    // Drizzle would begin a transaction of its own, and save it before the comparison.
    const session = Object.assign(Object.create(tx.session), { transaction: (step) => step(tx) });
    await tx.dialect.migrate(migrations, session, { migrationsFolder });
    const changed = await changedIn(tx, before, declaredIn(pending));
    if (changed.length > 0) {
      throw new UndeclaredChange(changed.join(", "));
    }
  });
  return pending.length;
}
