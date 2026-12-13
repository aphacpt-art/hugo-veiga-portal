import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { pesquisar } from '@/lib/pesquisa';

export const maxDuration = 30;

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: 'Sessão terminada. Entre de novo.' }, { status: 401 });
  const { imagem } = await request.json().catch(() => ({}));
  const m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(imagem || '');
  if (!m || m[2].length > 3_000_000) return NextResponse.json({ erro: 'Fotografia inválida ou demasiado grande.' }, { status: 400 });
  const r = await pesquisar(supabase, { imagem: m[2], mime: m[1] });
  const { data: cliente } = await supabase.from('clientes').select('id').eq('user_id', user.id).maybeSingle();
  if (cliente) await supabase.from('atividade').insert({ cliente_id: cliente.id, acao: 'pesquisa_foto', detalhe: { resultados: r.resultados.length } });
  return NextResponse.json(r);
}
