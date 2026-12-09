import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { properties } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

// GET /api/properties - Listar propiedades
export async function GET(request: NextRequest) {
  try {
    const companyId = process.env.DEFAULT_COMPANY_ID!;

    const result = await db
      .select()
      .from(properties)
      .where(eq(properties.companyId, companyId));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching properties:', error);
    return NextResponse.json(
      { error: 'Error al obtener propiedades' },
      { status: 500 }
    );
  }
}
