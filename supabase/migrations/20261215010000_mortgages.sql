CREATE TABLE mortgages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  loan_number TEXT,
  property_id UUID REFERENCES properties(id) ON DELETE SET NULL,
  account_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  file_name TEXT,
  storage_path TEXT,
  content_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE mortgages ENABLE ROW LEVEL SECURITY;
