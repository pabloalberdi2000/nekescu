// Clave de prestamista: ignora mayúsculas, tildes, espacios y tratamientos (Don, Doña),
// de modo que "Don Jose Ignacio ALBERDI PÉREZ" y "Jose Ignacio Alberdi Perez" sean el mismo.
export function lenderKey(lender: string | null | undefined): string {
  return (lender ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(don|dona|doña)\s+/, '')
    .trim();
}
