const MODEL = 'gemini-3.5-flash-lite';

export interface ParsedBankAlert {
  isBankMovement: boolean;
  accountLast4: string | null;
  movementType: 'credit' | 'debit' | null;
  amount: number | null;
  finalBalance: number | null;
  movementDate: string | null;
  description: string | null;
  category: 'mortgage_installment' | 'other' | null;
}

const responseSchema = {
  type: 'OBJECT',
  properties: {
    isBankMovement: { type: 'BOOLEAN' },
    accountLast4: { type: 'STRING', nullable: true },
    movementType: { type: 'STRING', nullable: true, enum: ['credit', 'debit'] },
    amount: { type: 'NUMBER', nullable: true },
    finalBalance: { type: 'NUMBER', nullable: true },
    movementDate: { type: 'STRING', nullable: true },
    description: { type: 'STRING', nullable: true },
    category: { type: 'STRING', nullable: true, enum: ['mortgage_installment', 'other'] },
  },
  required: ['isBankMovement'],
};

const prompt = `Eres un asistente contable. El texto siguiente es un correo de aviso de movimiento de un banco.
Indica si describe un movimiento real en una cuenta (ingreso o cargo). Si es publicidad, un aviso de seguridad o cualquier otra cosa, responde isBankMovement=false y deja el resto a null.
Si describe un movimiento:
- movementType: "credit" si entra dinero (ingreso, abono), "debit" si sale (cargo, adeudo, pago, transferencia enviada).
- amount: importe positivo, con punto decimal, sin símbolo.
- accountLast4: los últimos 4 dígitos visibles de la cuenta.
- finalBalance: saldo final resultante, si aparece.
- movementDate: fecha del movimiento en YYYY-MM-DD, si aparece.
- description: concepto o contraparte del movimiento, si aparece.
- category: "mortgage_installment" si el movimiento es el pago de una cuota de préstamo o hipoteca (por ejemplo "Liquid. cuota ptmo", "cuota préstamo", "recibo hipoteca", "cuota hipotecaria"); "other" en cualquier otro caso.
No inventes datos: si un campo no aparece en el texto, usa null.

Correo:
`;

export async function parseBankAlert(text: string): Promise<ParsedBankAlert> {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY!,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt + text.slice(0, 8000) }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        temperature: 0,
      },
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Gemini ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error('Gemini no devolvió contenido');
  return JSON.parse(content) as ParsedBankAlert;
}
