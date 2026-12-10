'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';

export interface DocumentOption {
  id: string;
  title: string;
}

export function MovementDocuments({
  movementId,
  linked,
  allDocuments,
}: {
  movementId: string;
  linked: DocumentOption[];
  allDocuments: DocumentOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const linkedIds = new Set(linked.map((doc) => doc.id));
  const available = allDocuments.filter((doc) => !linkedIds.has(doc.id));

  const link = async (documentId: string) => {
    setSaving(true);
    try {
      const response = await fetch(`/api/bank-transactions/${movementId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        alert(body.error ?? 'Error al vincular el documento');
        return;
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const unlink = async (documentId: string) => {
    setSaving(true);
    try {
      const response = await fetch(`/api/bank-transactions/${movementId}/documents?documentId=${documentId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        alert('Error al desvincular el documento');
        return;
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="text-xs text-indigo-600 hover:underline whitespace-nowrap">
        {linked.length > 0 ? `Documentos (${linked.length})` : 'Vincular documento'}
      </button>

      {open && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Documentos del movimiento</h2>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto">
              <section>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Vinculados</h3>
                {linked.length === 0 ? (
                  <p className="text-sm text-gray-500">Ningún documento vinculado</p>
                ) : (
                  <ul className="divide-y divide-gray-200 border border-gray-200 rounded-md">
                    {linked.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between p-3">
                        <span className="text-sm text-gray-900">{doc.title}</span>
                        <button
                          disabled={saving}
                          onClick={() => unlink(doc.id)}
                          className="text-xs text-red-600 hover:underline disabled:opacity-50"
                        >
                          Desvincular
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Disponibles</h3>
                {available.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    No hay más documentos. Créalos en la sección Documentos.
                  </p>
                ) : (
                  <ul className="divide-y divide-gray-200 border border-gray-200 rounded-md">
                    {available.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between p-3">
                        <span className="text-sm text-gray-900">{doc.title}</span>
                        <button
                          disabled={saving}
                          onClick={() => link(doc.id)}
                          className="px-3 py-1.5 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Vincular
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
