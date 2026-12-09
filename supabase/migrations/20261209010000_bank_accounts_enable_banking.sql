ALTER TABLE bank_accounts RENAME COLUMN account_id TO account_uid;
ALTER TABLE bank_accounts ADD CONSTRAINT bank_accounts_account_uid_key UNIQUE (account_uid);
ALTER TABLE bank_accounts ADD COLUMN currency TEXT NOT NULL DEFAULT 'EUR';
ALTER TABLE bank_accounts ADD COLUMN consent_expires_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "Users access own company bank_accounts" ON bank_accounts;
CREATE POLICY "Users read own company bank_accounts" ON bank_accounts
  FOR SELECT USING (
    company_id::text = (auth.jwt() -> 'user_metadata' ->> 'company_id')
  );
