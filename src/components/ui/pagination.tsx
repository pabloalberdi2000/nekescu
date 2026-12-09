'use client';

export const PAGE_SIZE = 10;

export function pageCountOf(total: number) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

export function clampPage(page: number, total: number) {
  return Math.min(Math.max(1, page), pageCountOf(total));
}

export function paginate<T>(items: T[], page: number): T[] {
  const start = (clampPage(page, items.length) - 1) * PAGE_SIZE;
  return items.slice(start, start + PAGE_SIZE);
}

export function Pagination({
  page,
  total,
  onPageChange,
}: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (total <= PAGE_SIZE) return null;

  const current = clampPage(page, total);
  const pageCount = pageCountOf(total);
  const from = (current - 1) * PAGE_SIZE + 1;
  const to = Math.min(current * PAGE_SIZE, total);

  return (
    <div className="flex items-center justify-between px-6 py-3 border-t border-gray-200 bg-white">
      <p className="text-sm text-gray-600">
        {from}–{to} de {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(current - 1)}
          disabled={current === 1}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="text-sm text-gray-700">
          {current} / {pageCount}
        </span>
        <button
          onClick={() => onPageChange(current + 1)}
          disabled={current === pageCount}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}
