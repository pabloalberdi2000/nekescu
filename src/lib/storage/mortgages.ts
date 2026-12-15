import { createClient } from '@supabase/supabase-js';

const BUCKET = 'mortgages';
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

export async function uploadMortgageFile(path: string, file: Buffer, contentType: string) {
  const { error } = await getAdminClient().storage.from(BUCKET).upload(path, file, { contentType, upsert: false });
  if (error) throw error;
}

export async function createMortgageFileUrl(path: string) {
  const { data, error } = await getAdminClient().storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteMortgageFile(path: string) {
  const { error } = await getAdminClient().storage.from(BUCKET).remove([path]);
  if (error) throw error;
}
