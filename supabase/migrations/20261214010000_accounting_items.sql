CREATE TABLE accounting_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES accounting_documents(id) ON DELETE CASCADE,
  section TEXT,
  code TEXT,
  label TEXT NOT NULL,
  amount NUMERIC(14, 2),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE accounting_items ENABLE ROW LEVEL SECURITY;
