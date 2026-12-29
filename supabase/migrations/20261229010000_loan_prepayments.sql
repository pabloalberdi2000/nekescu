ALTER TABLE loans ADD COLUMN contract_schedule JSONB;

CREATE TABLE loan_prepayments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  prepayment_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  mode TEXT NOT NULL CHECK (mode IN ('reduce_term', 'reduce_installment')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE loan_prepayments ENABLE ROW LEVEL SECURITY;
