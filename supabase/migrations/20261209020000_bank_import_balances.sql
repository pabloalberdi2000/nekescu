ALTER TABLE bank_accounts ADD COLUMN initial_balance NUMERIC(12, 2);
ALTER TABLE bank_transactions ADD COLUMN balance_after NUMERIC(12, 2);
