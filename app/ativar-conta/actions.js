'use server';
import { createServiceClient } from '@/lib/supabase/server';

const soDigitos = (s) => (s || '').replace(/\D/g, '');

function nifValido(n) {
  if (!/^[1235689]\d{8}$/.test(n)) return false;
  let s = 0;
  for (let i = 0; i < 8; i++) s += Number(n[i]) * (9 - i);
  let c = 11 - (s % 11);
  if (c >= 10) c = 0;
  return c === Number(n[8]);
}

// O cliente ativa a conta sozinho: se o e-mail estiver na lista de clientes
// (e o NIF bater certo, quando a ficha tem NIF), recebe um e-mail para criar a password.
export async function ativarConta(_estado, form) {
  const email = String(form.get('email') || '').trim().toLowerCase();
  const nif = soDigitos(form.get('nif'));
  if (!email || !email.includes('@')) return { erro: 'Indique um e-mail válido.' };
  if (!nifValido(nif)) return { erro: 'Indique um NIF válido (9 dígitos).' };

  const servico = createServiceClient();
  const { data: cliente } = await servico.from('clientes')
    .select('id, nif, email, user_id, estado').eq('email', email).maybeSingle();

  if (!cliente) return { naoEncontrado: true };
  if (cliente.estado !== 'ativo') return { erro: 'Esta conta está bloqueada. Por favor contacte-nos.' };
  if (cliente.nif && soDigitos(cliente.nif) !== nif) return { erro: 'O NIF não corresponde ao e-mail indicado.' };

  // Ficha sem NIF: guarda o NIF indicado pelo cliente (se não pertencer a outra ficha)
  if (!cliente.nif) {
    const { error } = await servico.from('clientes').update({ nif }).eq('id', cliente.id);
    if (error) return { erro: 'Este NIF já está associado a outro e-mail. Por favor contacte-nos.' };
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.hugoveiga.pt';
  const redirectTo = `${site}/definir-password`;
  const { error } = cliente.user_id
    ? await servico.auth.resetPasswordForEmail(email, { redirectTo })
    : await servico.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error) {
    if (/rate|limit/i.test(error.message)) return { erro: 'Já enviámos um e-mail há pouco. Aguarde alguns minutos e verifique a caixa de spam.' };
    return { erro: 'Não foi possível enviar o e-mail. Tente novamente mais tarde.' };
  }
  await servico.from('clientes').update({ convidado_em: new Date().toISOString() }).eq('id', cliente.id);
  await servico.from('atividade').insert({ cliente_id: cliente.id, acao: 'ativacao_pedida', detalhe: 'Pedido de ativação pela página Ativar conta' }).then(() => {}, () => {});
  return { ok: true };
}
