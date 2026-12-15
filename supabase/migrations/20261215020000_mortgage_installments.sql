CREATE TABLE mortgage_installments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mortgage_id UUID NOT NULL REFERENCES mortgages(id) ON DELETE CASCADE,
  installment_date DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  principal NUMERIC(12, 2) NOT NULL,
  interest NUMERIC(12, 2) NOT NULL,
  pending_principal NUMERIC(14, 2),
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (mortgage_id, installment_date)
);
ALTER TABLE mortgage_installments ENABLE ROW LEVEL SECURITY;
