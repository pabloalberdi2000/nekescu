'use client';

import { useEffect, useRef, useState } from 'react';
import { MoreVertical, Pencil, Trash2 } from 'lucide-react';

// Botón de tres puntos con las acciones de una fila: editar y borrar.
export function RowActions({
  onEdit,
  onDelete,
  label = 'Factura',
}: {
  onEdit: () => void;
  onDelete: () => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block text-left" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="p-1.5 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"
        aria-label={`Acciones de ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreVertical className="w-5 h-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-40 bg-white border border-gray-200 rounded-md shadow-lg py-1">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="flex w-full items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Pencil className="w-4 h-4" /> Editar
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              if (confirm(`¿Borrar ${label.toLowerCase()}? Se quitará también su vínculo con movimientos.`)) onDelete();
            }}
            className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="w-4 h-4" /> Borrar
          </button>
        </div>
      )}
    </div>
  );
}
