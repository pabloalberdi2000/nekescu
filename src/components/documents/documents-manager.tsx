'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Edit, Plus, Trash2, X } from 'lucide-react';
import { Pagination, paginate } from '@/components/ui/pagination';
import { DOCUMENT_TYPES, DocumentType, documentSchema } from '@/lib/validations/document';

export interface DocumentRow {
  id: string;
  title: string;
  type: string;
  description: string | null;
  documentDate: string | null;
  hasPdf: boolean;
  linkedCount: number;
}

const dateFormat = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC' });
const inputClass =
  'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500';

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? fallback;
}

function DocumentModal({
  document,
  onClose,
  onSaved,
}: {
  document?: DocumentRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(document?.title ?? '');
  const [type, setType] = useState(document?.type ?? 'otro');
  const [description, setDescription] = useState(document?.description ?? '');
  const [documentDate, setDocumentDate] = useState(document?.documentDate?.slice(0, 10) ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = documentSchema.safeParse({ title, type, description, documentDate });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => (fieldErrors[String(issue.path[0])] = issue.message));
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSaving(true);

    try {
      const response = await fetch(document ? `/api/documents/${document.id}` : '/api/documents', {
        method: document ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        alert(await readError(response, 'Error al guardar el documento'));
        return;
      }
      const saved = await response.json();

      const pdf = (event.currentTarget.elements.namedItem('pdf') as HTMLInputElement).files?.[0];
      if (pdf) {
        const body = new FormData();
        body.append('file', pdf);
        const pdfResponse = await fetch(`/api/documents/${saved.id}/pdf`, { method: 'POST', body });
        if (!pdfResponse.ok) {
          alert(`El documento se guardó, pero el PDF no: ${await readError(pdfResponse, 'error desconocido')}`);
        }
      }

      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">{document ? 'Editar documento' : 'Nuevo documento'}</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo *</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className={inputClass}>
              {(Object.keys(DOCUMENT_TYPES) as DocumentType[]).map((key) => (
                <option key={key} value={key}>
                  {DOCUMENT_TYPES[key]}
                </option>
              ))}
            </select>
            {errors.type && <p className="mt-1 text-sm text-red-600">{errors.type}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Título *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
            {errors.title && <p className="mt-1 text-sm text-red-600">{errors.title}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClass} />
            {errors.description && <p className="mt-1 text-sm text-red-600">{errors.description}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fecha del documento</label>
            <input type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} className={inputClass} />
            {errors.documentDate && <p className="mt-1 text-sm text-red-600">{errors.documentDate}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">PDF (opcional)</label>
            <input
              name="pdf"
              type="file"
              accept="application/pdf"
              className="block w-full text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
            />
            {document?.hasPdf && <p className="mt-1 text-xs text-gray-500">Ya tiene un PDF; si subes otro lo reemplazará.</p>}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : document ? 'Actualizar' : 'Crear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DocumentsManager({ documents }: { documents: DocumentRow[] }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ open: boolean; document?: DocumentRow }>({ open: false });

  const handleDelete = async (document: DocumentRow) => {
    if (!confirm(`¿Eliminar el documento "${document.title}"? Se desvinculará de sus movimientos.`)) return;
    const response = await fetch(`/api/documents/${document.id}`, { method: 'DELETE' });
    if (!response.ok) {
      alert(await readError(response, 'Error al eliminar el documento'));
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={() => setModal({ open: true })}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
          Nuevo documento
        </button>
      </div>

      {documents.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No hay documentos</h3>
          <p className="text-gray-600">Crea un documento y luego vincúlalo a un movimiento</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipo</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Título</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Descripción</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Movimientos</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PDF</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginate(documents, page).map((document) => (
                  <tr key={document.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                        {DOCUMENT_TYPES[document.type as DocumentType] ?? document.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-900 max-w-xs truncate" title={document.title}>
                      {document.title}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {document.documentDate ? dateFormat.format(new Date(document.documentDate)) : '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 max-w-xs truncate" title={document.description ?? ''}>
                      {document.description || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{document.linkedCount}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {document.hasPdf ? (
                        <a href={`/api/documents/${document.id}/pdf`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                          Ver PDF
                        </a>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-3">
                        <button onClick={() => setModal({ open: true, document })} className="text-indigo-600 hover:text-indigo-900" title="Editar">
                          <Edit className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(document)} className="text-red-600 hover:text-red-900" title="Eliminar">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} total={documents.length} onPageChange={setPage} />
        </div>
      )}

      {modal.open && (
        <DocumentModal
          document={modal.document}
          onClose={() => setModal({ open: false })}
          onSaved={() => {
            setModal({ open: false });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
