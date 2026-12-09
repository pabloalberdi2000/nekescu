import { gmailGet } from '@/lib/gmail/oauth';

const searchQuery = (days: number) =>
  `newer_than:${days}d ((has:attachment filename:pdf) OR factura OR facturas OR emitida OR emitido OR gasto)`;

interface MessagePart {
  mimeType?: string;
  filename?: string;
  body?: { attachmentId?: string; size?: number };
  parts?: MessagePart[];
}

interface GmailMessage {
  id: string;
  payload: MessagePart & { headers?: { name: string; value: string }[] };
}

export interface PdfAttachment {
  messageId: string;
  subject: string;
  filename: string;
  attachmentId: string;
}

function collectPdfParts(part: MessagePart, found: MessagePart[] = []) {
  const isPdf = part.mimeType === 'application/pdf' || part.filename?.toLowerCase().endsWith('.pdf');
  if (isPdf && part.body?.attachmentId) found.push(part);
  part.parts?.forEach((child) => collectPdfParts(child, found));
  return found;
}

export async function listCandidateMessageIds(days: number) {
  const result = await gmailGet<{ messages?: { id: string }[] }>('/messages', {
    q: searchQuery(days),
    maxResults: '50',
  });
  return (result.messages ?? []).map((message) => message.id);
}

export async function getPdfAttachments(messageId: string): Promise<PdfAttachment[]> {
  const message = await gmailGet<GmailMessage>(`/messages/${messageId}`, { format: 'full' });
  const subject = message.payload.headers?.find((header) => header.name.toLowerCase() === 'subject')?.value ?? '';

  return collectPdfParts(message.payload).map((part) => ({
    messageId,
    subject,
    filename: part.filename || 'factura.pdf',
    attachmentId: part.body!.attachmentId!,
  }));
}

export async function downloadAttachment(messageId: string, attachmentId: string): Promise<Buffer> {
  const result = await gmailGet<{ data: string }>(`/messages/${messageId}/attachments/${attachmentId}`);
  return Buffer.from(result.data, 'base64url');
}
