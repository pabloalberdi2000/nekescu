import { createClient } from '@supabase/supabase-js';

const email = process.argv[2];
const password = process.env.PASSWORD;
const companyId = process.env.DEFAULT_COMPANY_ID;

if (!email || !password || !companyId) {
  console.error('Uso: PASSWORD="..." dotenv -e .env.local -- node scripts/create-user.mjs usuario@email.com');
  process.exit(1);
}

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { company_id: companyId },
});

if (error) {
  console.error('Error creando el usuario:', error.message);
  process.exit(1);
}

console.log(`Usuario creado: ${data.user.email} (empresa ${companyId})`);
