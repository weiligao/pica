CREATE TABLE "trades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"day" date NOT NULL,
	"name" text NOT NULL,
	"isin" text,
	"units" numeric,
	"price" numeric,
	"currency" text NOT NULL,
	"is_price_in_percent" boolean NOT NULL,
	"amount" numeric(18, 2),
	"amount_currency" text NOT NULL,
	"fees" numeric(18, 2) NOT NULL,
	"swiss_tax" numeric(18, 2) NOT NULL,
	"other_tax" numeric(18, 2) NOT NULL,
	"reference" text,
	CONSTRAINT "trades_document_id_position_unique" UNIQUE("document_id","position"),
	CONSTRAINT "trades_amount" CHECK ("trades"."amount" IS NOT NULL OR "trades"."kind" IN ('transfer_in', 'transfer_out', 'exchange_in', 'exchange_out')),
	CONSTRAINT "trades_not_negative" CHECK (least("trades"."amount", "trades"."fees", "trades"."swiss_tax", "trades"."other_tax") >= 0)
);
--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trades_account_id_index" ON "trades" USING btree ("account_id");
--> statement-breakpoint
-- Written by hand from here: the family sees them, and the owner adds them or takes them back with their document.
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON trades TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON trades FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON trades FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
CREATE POLICY removed ON trades FOR DELETE TO pica_app USING ((SELECT is_owner()));
