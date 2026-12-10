'use server';
import { redirect } from 'next/navigation';
import { createClient, createServiceClient } from '@/lib/supabase/server';

const soDigitos = (s) => (s || '').replace(/\D/g, '');

// Entrada de clientes só com e-mail + NIF (sem password).
// Confirma os dados na ficha e abre a sessão no servidor, sem enviar e-mails.
export async function entrarComNif(_estado, form) {
  const email = String(form.get('email') || '').trim().toLowerCase();
  const nif = soDigitos(form.get('nif'));
  if (!email.includes('@') || nif.length !== 9) return { erro: 'Indique o e-mail e o NIF (9 dígitos).' };

  const servico = createServiceClient();
  const { data: cliente } = await servico.from('clientes')
    .select('id, nif, user_id, estado').eq('email', email).maybeSingle();
  if (!cliente) return { erro: 'E-mail ou NIF incorretos.', contacto: true };
  if (cliente.estado !== 'ativo') return { erro: 'O seu acesso está suspenso. Por favor contacte-nos.' };

  // Proteção contra tentativas repetidas: 5 falhas em 15 minutos bloqueiam a ficha temporariamente
  const desde = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count } = await servico.from('atividade').select('id', { count: 'exact', head: true })
    .eq('cliente_id', cliente.id).eq('acao', 'entrada_falhada').gte('criado_em', desde);
  if ((count || 0) >= 5) return { erro: 'Demasiadas tentativas. Aguarde 15 minutos e tente de novo.' };

  if (!cliente.nif) return { erro: 'A sua ficha ainda não tem NIF registado. Peça-nos acesso e tratamos disso.', contacto: true };
  if (soDigitos(cliente.nif) !== nif) {
    await servico.from('atividade').insert({ cliente_id: cliente.id, acao: 'entrada_falhada', detalhe: 'NIF errado' });
    return { erro: 'E-mail ou NIF incorretos.' };
  }

  // Garante que existe a conta de login (o gatilho liga-a à ficha pelo e-mail)
  if (!cliente.user_id) {
    const { error } = await servico.auth.admin.createUser({ email, email_confirm: true });
    if (error && !/already|registered|exists/i.test(error.message)) return { erro: 'Não foi possível entrar. Tente novamente.' };
  }
  const { data: link, error: eLink } = await servico.auth.admin.generateLink({ type: 'magiclink', email });
  if (eLink) return { erro: 'Não foi possível entrar. Tente novamente.' };

  const supabase = await createClient();
  const { error: eSessao } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  if (eSessao) return { erro: 'Não foi possível entrar. Tente novamente.' };

  await servico.from('clientes').update({ ultimo_acesso: new Date().toISOString() }).eq('id', cliente.id);
  await servico.from('atividade').insert({ cliente_id: cliente.id, acao: 'entrada', detalhe: 'E-mail + NIF' });
  redirect('/');
}
