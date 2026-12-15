CREATE TABLE accounting_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  pattern TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit', 'any')),
  amount_min NUMERIC(14, 2),
  amount_max NUMERIC(14, 2),
  account_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 100,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE accounting_rules ENABLE ROW LEVEL SECURITY;
