// Decide si una factura es emitida (la emitimos nosotros) o recibida (nos la emiten).
// Se basa en el NIF de nuestra empresa frente al emisor y al receptor que devuelve la extracción.

export type InvoiceDirection = 'issued' | 'received' | 'unknown';

const normalize = (nif: string | null | undefined) => (nif ?? '').replace(/[\s-]+/g, '').toUpperCase();

export function detectDirection(
  ourNif: string,
  issuerNif: string | null | undefined,
  receiverNif: string | null | undefined
): InvoiceDirection {
  const ours = normalize(ourNif);
  const issuer = normalize(issuerNif);
  const receiver = normalize(receiverNif);

  if (!ours) return 'unknown';
  if (issuer === ours) return 'issued';
  if (receiver === ours) return 'received';
  return 'unknown';
}
