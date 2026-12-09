CREATE TABLE processed_emails (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  note TEXT,
  processed_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE processed_emails ENABLE ROW LEVEL SECURITY;
