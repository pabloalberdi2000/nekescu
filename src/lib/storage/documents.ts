import { createClient } from '@supabase/supabase-js';

const BUCKET = 'documents';
const SIGNED_URL_SECONDS = 300;

let adminClient: ReturnType<typeof createClient> | null = null;

function getAdminClient() {
  if (!adminClient) {
    adminClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  }
  return adminClient;
}

export async function uploadDocumentPdf(companyId: string, documentId: string, file: Buffer) {
  const path = `${companyId}/${documentId}.pdf`;
  const { error } = await getAdminClient()
    .storage.from(BUCKET)
    .upload(path, file, { contentType: 'application/pdf', upsert: true });
  if (error) throw error;
  return path;
}

export async function createDocumentPdfUrl(path: string) {
  const { data, error } = await getAdminClient()
    .storage.from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}
