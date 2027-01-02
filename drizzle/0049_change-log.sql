CREATE TABLE "change_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "change_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"table_name" text NOT NULL,
	"action" text NOT NULL,
	"subject" jsonb NOT NULL,
	"fields" text[] NOT NULL,
	"before" jsonb NOT NULL,
	"after" jsonb NOT NULL
);
--> statement-breakpoint
-- Written by hand from here. Triggers write the change history, so that no change can be forgotten, and the app itself
-- can't add a made-up entry. Each says which columns tell what was changed, which are noted with their values, and of
-- which only that they changed: those that Pica promises to forget once somebody deletes them, and those not everybody
-- may see.
CREATE FUNCTION log_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor text := nullif(current_setting('app.actor_id', true), '');
  old_row jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  new_row jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  noted text[] := string_to_array(TG_ARGV[1], ' ');
  changed text[] := '{}';
BEGIN
  -- Nobody did it by hand, such as an import or a migration.
  IF actor IS NULL THEN
    RETURN NULL;
  END IF;
  -- It only went along with what it belonged to, which is gone already. (pg_trigger_depth() can't tell: Postgres runs
  -- the triggers of a cascade as if the statement itself had deleted the rows.)
  IF TG_OP = 'DELETE' AND (
    NOT EXISTS (SELECT FROM public.properties WHERE id = (old_row ->> 'property_id')::uuid)
      AND old_row ->> 'property_id' IS NOT NULL
    OR NOT EXISTS (SELECT FROM public.tenancies WHERE id = (old_row ->> 'tenancy_id')::uuid)
      AND old_row ->> 'tenancy_id' IS NOT NULL
    OR NOT EXISTS (SELECT FROM public.payments WHERE id = (old_row ->> 'payment_id')::uuid)
      AND old_row ->> 'payment_id' IS NOT NULL
  ) THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    changed := ARRAY(
      SELECT name FROM unnest(noted || string_to_array(TG_ARGV[2], ' ')) AS name
      WHERE old_row -> name IS DISTINCT FROM new_row -> name
    );
    IF changed = '{}' THEN
      RETURN NULL;
    END IF;
    noted := ARRAY(SELECT name FROM unnest(noted) AS name WHERE name = ANY (changed));
  END IF;
  INSERT INTO public.change_log (user_id, table_name, action, subject, fields, before, after)
  SELECT
    actor,
    TG_TABLE_NAME,
    CASE TG_OP WHEN 'INSERT' THEN 'added' WHEN 'UPDATE' THEN 'changed' ELSE 'removed' END,
    (SELECT coalesce(jsonb_object_agg(name, coalesce(new_row, old_row) ->> name), '{}')
      FROM unnest(string_to_array(TG_ARGV[0], ' ')) AS name),
    changed,
    CASE WHEN old_row IS NULL THEN '{}' ELSE
      (SELECT coalesce(jsonb_object_agg(name, old_row ->> name), '{}') FROM unnest(noted) AS name) END,
    CASE WHEN new_row IS NULL THEN '{}' ELSE
      (SELECT coalesce(jsonb_object_agg(name, new_row ->> name), '{}') FROM unnest(noted) AS name) END;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION log_change() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER log_change AFTER UPDATE ON accounts FOR EACH ROW
  EXECUTE FUNCTION log_change('id', 'name type holder_id takes_capital', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER UPDATE ON banks FOR EACH ROW
  EXECUTE FUNCTION log_change('id', 'website', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR DELETE ON absences FOR EACH ROW
  EXECUTE FUNCTION log_change('account_id first_day last_day', '', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER UPDATE ON flags FOR EACH ROW
  EXECUTE FUNCTION log_change('document_id account_id kind', 'answer', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER UPDATE ON documents FOR EACH ROW
  EXECUTE FUNCTION log_change('id', 'status', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON payee_categories FOR EACH ROW
  EXECUTE FUNCTION log_change('payee', 'category', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON payment_categories FOR EACH ROW
  EXECUTE FUNCTION log_change('payment_id', 'category', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON holding_classes FOR EACH ROW
  EXECUTE FUNCTION log_change('isin', 'class', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON company_expenses FOR EACH ROW
  EXECUTE FUNCTION log_change('payment_id', 'is_repaid', 'salary_id');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON payment_checks FOR EACH ROW
  EXECUTE FUNCTION log_change('payment_id kind', '', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON suspicion_limits FOR EACH ROW
  EXECUTE FUNCTION log_change('name', 'value', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON balance_alerts FOR EACH ROW
  EXECUTE FUNCTION log_change('id account_id', 'side amount seen_day', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON amortization_plans FOR EACH ROW
  EXECUTE FUNCTION log_change('account_id first_day', 'last_day every amount rate', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON extra_repayments FOR EACH ROW
  EXECUTE FUNCTION log_change('account_id day', 'amount', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON time_deposit_terms FOR EACH ROW
  EXECUTE FUNCTION log_change('account_id', 'rate last_day', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON forecast_assumptions FOR EACH ROW
  EXECUTE FUNCTION log_change('', 'inflation cash bonds shares other health payout_tax', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON properties FOR EACH ROW
  EXECUTE FUNCTION log_change('id', '', 'name kind country address');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON property_shares FOR EACH ROW
  EXECUTE FUNCTION log_change('property_id first_day', '', 'user_id co_owner_id numerator denominator');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON property_values FOR EACH ROW
  EXECUTE FUNCTION log_change('property_id day', '', 'value source');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON property_years FOR EACH ROW
  EXECUTE FUNCTION log_change('property_id year', '', 'additional_costs fund_paid fund_balance tax_value rental_value');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON property_documents FOR EACH ROW
  EXECUTE FUNCTION log_change('property_id document_id', '', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON mortgage_properties FOR EACH ROW
  EXECUTE FUNCTION log_change('account_id property_id', '', '');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON borrower_people FOR EACH ROW
  EXECUTE FUNCTION log_change('account_id', '', 'name user_id co_owner_id');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON payee_properties FOR EACH ROW
  EXECUTE FUNCTION log_change('property_id', '', 'payee weight');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON payment_properties FOR EACH ROW
  EXECUTE FUNCTION log_change('payment_id property_id', '', 'weight');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON contacts FOR EACH ROW
  EXECUTE FUNCTION log_change('id property_id', '', 'role name phone email');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON tenancies FOR EACH ROW
  EXECUTE FUNCTION log_change('id', '', 'first_day last_day name phone email');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON rents FOR EACH ROW
  EXECUTE FUNCTION log_change('tenancy_id property_id first_day', '', 'net additional_costs index_month');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON deposits FOR EACH ROW
  EXECUTE FUNCTION log_change('tenancy_id', '', 'agreed bank is_tenants paid_on returned_on balance balance_day');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON retirement_plans FOR EACH ROW
  EXECUTE FUNCTION log_change('user_id', '', 'birth_year retirement_age last_age currency spending health_premium saving other_income ahv ahv_age german_pension german_pension_age paid_pension');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON tax_residencies FOR EACH ROW
  EXECUTE FUNCTION log_change('user_id first_day', '', 'country canton has_other_home');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON pdf_passwords FOR EACH ROW
  EXECUTE FUNCTION log_change('id', '', 'label');
--> statement-breakpoint
CREATE TRIGGER log_change AFTER INSERT OR UPDATE OR DELETE ON import_folders FOR EACH ROW
  EXECUTE FUNCTION log_change('', '', 'folder dry_run_folder');
--> statement-breakpoint
-- As for the import log: an entry stays as it was written.
CREATE FUNCTION keep_change_log() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'The change history is never changed' USING ERRCODE = 'insufficient_privilege';
END
$$;
--> statement-breakpoint
CREATE TRIGGER keep_log BEFORE UPDATE OR DELETE OR TRUNCATE ON change_log FOR EACH STATEMENT EXECUTE FUNCTION keep_change_log();
--> statement-breakpoint
ALTER TABLE change_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON change_log TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON change_log FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
