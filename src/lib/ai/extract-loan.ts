const MODEL = 'gemini-3.5-flash-lite';

export interface ExtractedLoanInstallment {
  date: string;
  amount: number;
  principal: number;
  interest: number;
  pendingPrincipal: number;
}

export interface ExtractedLoan {
  isLoanContract: boolean;
  lender: string | null;
  contractNumber: string | null;
  principal: number | null;
  annualRate: number | null;
  rateType: 'fixed' | 'variable' | 'mixed' | null;
  startDate: string | null;
  termMonths: number | null;
  paymentDay: number | null;
  installmentAmount: number | null;
  installments: ExtractedLoanInstallment[];
}

const responseSchema = {
  type: 'OBJECT',
  properties: {
    isLoanContract: { type: 'BOOLEAN' },
    lender: { type: 'STRING', nullable: true },
    contractNumber: { type: 'STRING', nullable: true },
    principal: { type: 'NUMBER', nullable: true },
    annualRate: { type: 'NUMBER', nullable: true },
    rateType: { type: 'STRING', nullable: true, enum: ['fixed', 'variable', 'mixed'] },
    startDate: { type: 'STRING', nullable: true },
    termMonths: { type: 'INTEGER', nullable: true },
    paymentDay: { type: 'INTEGER', nullable: true },
    installmentAmount: { type: 'NUMBER', nullable: true },
    installments: {
      type: 'ARRAY',
      nullable: true,
      items: {
        type: 'OBJECT',
        properties: {
          date: { type: 'STRING' },
          amount: { type: 'NUMBER' },
          principal: { type: 'NUMBER' },
          interest: { type: 'NUMBER' },
          pendingPrincipal: { type: 'NUMBER' },
        },
        required: ['date', 'amount', 'principal', 'interest', 'pendingPrincipal'],
      },
    },
  },
  required: ['isLoanContract', 'installments'],
};

const prompt = `Eres un asistente financiero. Analiza el contrato de préstamo adjunto.
Si el documento NO es un contrato de préstamo o financiación, responde isLoanContract=false y deja el resto a null o vacío.
Si lo es, extrae:
- lender: entidad prestamista.
- contractNumber: número de préstamo o contrato.
- principal: capital concedido, con punto decimal.
- annualRate: tipo de interés nominal anual en porcentaje (ejemplo: 3.25). Si solo aparece la TAE, usa el tipo nominal si existe; si no, la TAE.
- rateType: "fixed" si el tipo es fijo, "variable" si depende de un índice (Euríbor, etc.), "mixed" si cambia de fijo a variable.
- startDate: fecha de formalización o de primera disposición (YYYY-MM-DD).
- termMonths: plazo total en meses.
- paymentDay: día del mes en que se paga la cuota.
- installmentAmount: importe de la cuota mensual, si aparece.
- installments: si el contrato incluye un cuadro de amortización con las cuotas, lista cada cuota con date (YYYY-MM-DD), amount, principal, interest y pendingPrincipal (capital pendiente tras pagarla). Si no hay cuadro, devuelve una lista vacía.
Importes con punto decimal, sin símbolo. No inventes datos: si un campo no aparece, usa null.`;

export async function extractLoanContract(pdf: Buffer): Promise<ExtractedLoan> {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY!,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'application/pdf', data: pdf.toString('base64') } },
          ],
        },
      ],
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
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini no devolvió contenido');
  const parsed = JSON.parse(text) as ExtractedLoan;
  return { ...parsed, installments: parsed.installments ?? [] };
}
