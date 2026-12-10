ALTER TABLE documents ADD COLUMN type TEXT NOT NULL DEFAULT 'otro'
  CHECK (type IN ('contrato', 'recibo', 'justificante', 'presupuesto', 'otro'));
