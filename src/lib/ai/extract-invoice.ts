const MODEL = 'gemini-3.5-flash-lite';

export interface ExtractedInvoice {
  isInvoice: boolean;
  invoiceNumber: string | null;
  series: string | null;
  issueDate: string | null;
  dueDate: string | null;
  issuerName: string | null;
  issuerNif: string | null;
  concept: string | null;
  subtotal: number | null;
  vatRate: number | null;
  vatAmount: number | null;
  irpfAmount: number | null;
  total: number | null;
}

const responseSchema = {
  type: 'OBJECT',
  properties: {
    isInvoice: { type: 'BOOLEAN' },
    invoiceNumber: { type: 'STRING', nullable: true },
    series: { type: 'STRING', nullable: true },
    issueDate: { type: 'STRING', nullable: true },
    dueDate: { type: 'STRING', nullable: true },
    issuerName: { type: 'STRING', nullable: true },
    issuerNif: { type: 'STRING', nullable: true },
    concept: { type: 'STRING', nullable: true },
    subtotal: { type: 'NUMBER', nullable: true },
    vatRate: { type: 'NUMBER', nullable: true },
    vatAmount: { type: 'NUMBER', nullable: true },
    irpfAmount: { type: 'NUMBER', nullable: true },
    total: { type: 'NUMBER', nullable: true },
  },
  required: ['isInvoice'],
};

function buildPrompt(ourCompanyNif: string) {
  return `Eres un asistente contable. Analiza el documento adjunto.
Nuestra empresa es el RECEPTOR de la factura (NIF ${ourCompanyNif}). El EMISOR es el proveedor que la emite, es decir, el otro NIF distinto al nuestro.
Si el documento NO es una factura, responde isInvoice=false y deja el resto a null.
Si es una factura, extrae sus datos:
- Fechas en formato YYYY-MM-DD.
- Importes como número decimal con punto (ejemplo: 1234.56), sin símbolo de moneda.
- vatRate es el porcentaje de IVA (ejemplo: 21).
- irpfAmount es la retención de IRPF como importe positivo, o null si no hay.
- total es el importe total a pagar.`;
}

export async function extractInvoice(pdf: Buffer, ourCompanyNif: string): Promise<ExtractedInvoice> {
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
            { text: buildPrompt(ourCompanyNif) },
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

  return JSON.parse(text) as ExtractedInvoice;
}
