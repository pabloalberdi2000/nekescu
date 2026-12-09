'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

export function SyncButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleSync = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/bank/sync', { method: 'POST' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);

      const failed = (body.results as { ok: boolean }[]).filter((result) => !result.ok).length;
      if (failed > 0) alert(`${failed} cuenta(s) no se pudieron actualizar`);

      router.refresh();
    } catch {
      alert('Error al actualizar los saldos');
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleSync}
      disabled={loading}
      className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 disabled:opacity-50"
    >
      <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
      {loading ? 'Actualizando...' : 'Actualizar ahora'}
    </button>
  );
}
