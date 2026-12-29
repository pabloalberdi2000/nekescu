-- Un movimiento bancario puede repartirse entre varios préstamos (importe por asignación).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'loan_interest_payments'::regclass AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE loan_interest_payments DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

-- Año de devengo de los intereses (puede ser distinto del año del pago).
ALTER TABLE loan_interest_payments ADD COLUMN interest_year INTEGER;
