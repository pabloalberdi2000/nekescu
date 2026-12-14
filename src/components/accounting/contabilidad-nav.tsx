import Link from 'next/link';

const TABS = [
  { key: 'documentos', label: 'Documentos', href: '/dashboard/contabilidad' },
  { key: 'diario', label: 'Libro diario', href: '/dashboard/contabilidad/diario' },
  { key: 'balance', label: 'Balance y PyG', href: '/dashboard/contabilidad/balance' },
];

export function ContabilidadNav({ active }: { active: string }) {
  return (
    <div className="flex gap-2 border-b border-gray-200">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
            active === tab.key ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
