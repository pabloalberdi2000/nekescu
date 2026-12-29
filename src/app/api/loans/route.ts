import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { db } from '@/lib/db';
import { loans } from '@/lib/db/schema';
import { extractLoanContract } from '@/lib/ai/extract-loan';
import { ScheduleRow } from '@/lib/loans/schedule';
import { rebuildLoanSchedule } from '@/lib/loans/rebuild';
import { uploadMortgageFile, deleteMortgageFile } from '@/lib/storage/mortgages';

const MAX_BYTES = 20 * 1024 * 1024;

// POST /api/loans - Sube el contrato PDF, extrae sus datos y crea el préstamo con su cuadro.
export async function POST(request: NextRequest) {
  let storagePath: string | null = null;
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Sube el contrato en PDF' }, { status: 400 });
    }
    if (file.type !== 'application/pdf') return NextResponse.json({ error: 'El contrato debe ser un PDF' }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'El fichero supera los 20 MB' }, { status: 400 });

    const pdf = Buffer.from(await file.arrayBuffer());
    const extracted = await extractLoanContract(pdf);
    if (!extracted.isLoanContract || extracted.principal === null || extracted.annualRate === null || !extracted.startDate || !extracted.termMonths) {
      return NextResponse.json(
        { error: 'No se pudieron leer los datos del contrato (capital, tipo, fecha y plazo). Revisa que sea un contrato de préstamo.' },
        { status: 422 }
      );
    }

    const companyId = process.env.DEFAULT_COMPANY_ID!;
    const id = randomUUID();
    const terms = {
      principal: extracted.principal,
      annualRate: extracted.annualRate,
      startDate: extracted.startDate,
      termMonths: extracted.termMonths,
      paymentDay: extracted.paymentDay,
      installmentAmount: extracted.installmentAmount,
    };

    // Si el contrato trae su cuadro se guarda para usarlo tal cual hasta la primera amortización anticipada.
    const contractSchedule: ScheduleRow[] | null =
      extracted.installments.length > 0
        ? extracted.installments.map((row) => ({
            date: row.date,
            amount: row.amount,
            principal: row.principal,
            interest: row.interest,
            pendingPrincipal: row.pendingPrincipal,
          }))
        : null;

    storagePath = `loans/${companyId}/${id}.pdf`;
    await uploadMortgageFile(storagePath, pdf, 'application/pdf');

    const name =
      String(form.get('name') ?? '').trim() ||
      [extracted.lender, extracted.contractNumber].filter(Boolean).join(' - ') ||
      file.name;

    const created = await db.transaction(async (tx) => {
      const [loan] = await tx
        .insert(loans)
        .values({
          id,
          companyId,
          name,
          lender: extracted.lender,
          contractNumber: extracted.contractNumber,
          principal: terms.principal.toFixed(2),
          annualRate: terms.annualRate.toFixed(4),
          rateType: extracted.rateType ?? 'unknown',
          startDate: terms.startDate,
          termMonths: terms.termMonths,
          paymentDay: terms.paymentDay,
          installmentAmount: terms.installmentAmount === null ? null : terms.installmentAmount.toFixed(2),
          contractSchedule,
          fileName: file.name,
          storagePath,
          contentType: 'application/pdf',
        })
        .returning();
      return loan;
    });

    const installments = await rebuildLoanSchedule(created.id);
    return NextResponse.json({ ...created, installments, source: contractSchedule ? 'contract' : 'calculated' }, { status: 201 });
  } catch (error) {
    console.error('Error creating loan:', error);
    if (storagePath) await deleteMortgageFile(storagePath).catch(() => undefined);
    return NextResponse.json({ error: 'Error al procesar el contrato' }, { status: 500 });
  }
}
