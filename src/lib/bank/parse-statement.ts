import readXlsxFile from 'read-excel-file/node';

export interface StatementRow {
  date: string;
  valueDate: string | null;
  concept: string;
  amount: string;
  balance: string | null;
}

export class InvalidStatementError extends Error {}

type Cell = string | number | boolean | Date | null;

function normalize(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

function toIsoDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDate(value: Cell): string | null {
  if (value instanceof Date) return toIsoDate(value);
  if (typeof value === 'number') {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    return toIsoDate(new Date(excelEpoch.getTime() + value * 24 * 60 * 60 * 1000));
  }
  const match = String(value ?? '').trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

function parseAmount(value: Cell): string | null {
  if (typeof value === 'number') return value.toFixed(2);
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/\s|€/g, '').replace(/\./g, '').replace(',', '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : null;
}

function findColumn(headers: string[], predicate: (header: string) => boolean) {
  const index = headers.findIndex(predicate);
  return index === -1 ? null : index;
}

export async function parseStatement(buffer: Buffer): Promise<StatementRow[]> {
  const sheets = (await readXlsxFile(buffer)) as unknown as { data: Cell[][] }[];
  const rows = sheets[0]?.data ?? [];

  const headerIndex = rows.findIndex((row) => {
    const headers = row.map(normalize);
    return headers.some((h) => h.includes('fecha')) && headers.some((h) => h.includes('importe'));
  });
  if (headerIndex === -1) {
    throw new InvalidStatementError('No se encontró la cabecera (Fecha, Concepto, Importe) en el fichero');
  }

  const headers = rows[headerIndex].map(normalize);
  const dateCol = findColumn(headers, (h) => h.includes('fecha') && !h.includes('valor'));
  const valueDateCol = findColumn(headers, (h) => h.includes('fecha') && h.includes('valor'));
  const conceptCol =
    findColumn(headers, (h) => h.includes('concepto')) ?? findColumn(headers, (h) => h.includes('descripcion'));
  const amountCol = findColumn(headers, (h) => h.includes('importe'));
  const balanceCol = findColumn(headers, (h) => h.includes('saldo'));

  if (dateCol === null || amountCol === null || conceptCol === null) {
    throw new InvalidStatementError('Faltan columnas obligatorias: fecha, concepto o importe');
  }

  const statement: StatementRow[] = [];

  for (const row of rows.slice(headerIndex + 1)) {
    const date = parseDate(row[dateCol]);
    const amount = parseAmount(row[amountCol]);
    if (!date || amount === null) continue;

    statement.push({
      date,
      valueDate: valueDateCol !== null ? parseDate(row[valueDateCol]) : null,
      concept: String(row[conceptCol] ?? '').trim(),
      amount,
      balance: balanceCol !== null ? parseAmount(row[balanceCol]) : null,
    });
  }

  if (statement.length === 0) {
    throw new InvalidStatementError('El fichero no contiene movimientos');
  }

  // Los extractos suelen venir del más reciente al más antiguo
  if (statement[0].date > statement[statement.length - 1].date) {
    statement.reverse();
  }

  return statement;
}
