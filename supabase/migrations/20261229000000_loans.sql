CREATE TABLE loans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  lender TEXT,
  contract_number TEXT,
  principal NUMERIC(14, 2) NOT NULL,
  annual_rate NUMERIC(8, 4) NOT NULL,
  rate_type TEXT NOT NULL DEFAULT 'unknown',
  start_date DATE NOT NULL,
  term_months INTEGER NOT NULL,
  payment_day INTEGER,
  installment_amount NUMERIC(14, 2),
  file_name TEXT,
  storage_path TEXT,
  content_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE loans ENABLE ROW LEVEL SECURITY;

CREATE TABLE loan_installments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  installment_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL,
  principal NUMERIC(14, 2) NOT NULL,
  interest NUMERIC(14, 2) NOT NULL,
  pending_principal NUMERIC(14, 2) NOT NULL,
  source TEXT NOT NULL DEFAULT 'calculated',
  UNIQUE (loan_id, installment_date)
);
ALTER TABLE loan_installments ENABLE ROW LEVEL SECURITY;
