import { createServiceClient } from '@/lib/supabase/server';

// Visita diária (Vercel Cron) para o Supabase grátis não pausar por falta de uso
export const dynamic = 'force-dynamic';

export async function GET() {
  const { count, error } = await createServiceClient().from('empresas').select('id', { count: 'exact', head: true });
  if (error) return Response.json({ ok: false, erro: error.message }, { status: 500 });
  return Response.json({ ok: true, empresas: count, em: new Date().toISOString() });
}
