-- Once, before the first real document: removes everything that was imported to try Pica. What people are, their
-- passkeys and the exchange rates stay. The import log can't be emptied in any other way, and shouldn't be again.
-- Changes: accounts, banks, account_numbers, account_holders, changes, documents, statements, payments, holdings, terms
-- Changes: borrowers, expected_pensions, amortization_plans, extra_repayments, flags, absences, import_log
-- Changes: payee_categories, payment_categories, holding_classes, instruments, uploads, dry_runs, dry_run_files
DO $$
BEGIN
  -- The made-up documents are all from these. Anything else could be real, so then nothing is removed.
  IF EXISTS (
    SELECT FROM banks WHERE name NOT IN ('Musterbank', 'Beispielbank', 'Musterkasse', 'Beispielversicherung')
  ) THEN
    RAISE EXCEPTION 'There is a bank that is not made up, so nothing was removed';
  END IF;
END
$$;
--> statement-breakpoint
ALTER TABLE import_log DISABLE TRIGGER keep_log;
--> statement-breakpoint
TRUNCATE accounts, banks, account_numbers, account_holders, changes, documents, statements, payments, holdings, terms,
  borrowers, expected_pensions, amortization_plans, extra_repayments, flags, absences, import_log, payee_categories,
  payment_categories, holding_classes, instruments, uploads, dry_runs, dry_run_files RESTART IDENTITY;
--> statement-breakpoint
ALTER TABLE import_log ENABLE TRIGGER keep_log;
