import { redirect } from 'next/navigation';

// Las hipotecas están ahora en Financiaciones, junto a los préstamos personales.
export default function HipotecasPage() {
  redirect('/dashboard/financiaciones?tab=hipotecas');
}
