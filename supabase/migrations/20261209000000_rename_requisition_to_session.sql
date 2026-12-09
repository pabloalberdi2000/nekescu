-- Enable Banking usa sesiones (no requisitions) y una sesión puede tener varias cuentas
ALTER TABLE bank_accounts DROP CONSTRAINT IF EXISTS bank_accounts_requisition_id_key;
ALTER TABLE bank_accounts RENAME COLUMN requisition_id TO session_id;
