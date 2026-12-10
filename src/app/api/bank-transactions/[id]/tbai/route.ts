import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sendMovementToTbai, TbaiError } from '@/lib/tbai/send';

export const maxDuration = 300;

const bodySchema = z.object({
  contactId: z.string().uuid('Inquilino no válido'),
  propertyId: z.string().uuid('Piso no válido'),
  series: z.string().trim().min(1, 'La serie es obligatoria'),
  number: z.string().trim().min(1, 'El número es obligatorio'),
  concept: z.string().trim().min(1, 'El concepto es obligatorio'),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = bodySchema.parse(await request.json());
    const result = await sendMovementToTbai({ movementId: id, ...body });
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    if (error instanceof TbaiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error sending movement to TicketBAI:', error);
    const message = error instanceof Error ? error.message : 'Error al enviar a TicketBAI';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
