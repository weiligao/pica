-- The import accepted any code. From now on it only stores the official one for renminbi, which exchange rates use.
-- An account's number is stored as a hash made with its currency, so the old ones would never match again. Without one,
-- the next statement finds the account by its last digits, and somebody is asked about the number.
-- Changes: accounts.currency, holdings.currency, trades.currency, trades.amount_currency, account_numbers
DELETE FROM account_numbers WHERE account_id IN (SELECT id FROM accounts WHERE currency IN ('RMB', 'CNH'));
--> statement-breakpoint
UPDATE accounts SET currency = 'CNY' WHERE currency IN ('RMB', 'CNH');
--> statement-breakpoint
UPDATE holdings SET currency = 'CNY' WHERE currency IN ('RMB', 'CNH');
--> statement-breakpoint
UPDATE trades SET currency = 'CNY' WHERE currency IN ('RMB', 'CNH');
--> statement-breakpoint
UPDATE trades SET amount_currency = 'CNY' WHERE amount_currency IN ('RMB', 'CNH');
