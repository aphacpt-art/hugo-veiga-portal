import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createServiceClient } from '@/lib/supabase/server';
import { linkFicheiro } from '@/lib/webtuga';
import { embeddings, textoDeDocumento, vetor, LimiteIA } from '@/lib/ia';

// Chamado só pelo GitHub Actions (.github/workflows/indexar.yml), que lê os catálogos e envia
// as fotografias e o texto de cada página. A autenticação é o token OIDC do próprio GitHub:
// não há segredos guardados no GitHub.
export const maxDuration = 60;
const REPO = 'aphacpt-art/hugo-veiga-portal';
const GITHUB = 'https://token.actions.githubusercontent.com';
const jwks = createRemoteJWKSet(new URL(`${GITHUB}/.well-known/jwks`));

async function autorizado(request) {
  const t = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) return false;
  try {
    const { payload } = await jwtVerify(t, jwks, { issuer: GITHUB, audience: 'hugo-veiga-portal' });
    return payload.repository === REPO && payload.ref === 'refs/heads/main';
  } catch { return false; }
}

const negado = () => NextResponse.json({ erro: 'Não autorizado.' }, { status: 401 });

export async function GET(request) {
  if (!(await autorizado(request))) return negado();
  const db = createServiceClient();
  const { data: chave } = await db.rpc('config_privada', { p_chave: 'gemini_api_key' });
  if (!chave && !process.env.GEMINI_API_KEY) return NextResponse.json({ documentos: [], aviso: 'Falta a chave da Google.' });
  const { data, error } = await db.from('documentos')
    .select('id, empresa_id, titulo, formato, origem, ficheiro_path, indice_pagina, tamanho_bytes')
    .eq('ativo', true).in('indice_estado', ['pendente', 'a_ler'])
    .order('tamanho_bytes', { ascending: true, nullsFirst: false });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  const documentos = [];
  for (const d of data) {
    let url;
    if (d.origem === 'webtuga') url = linkFicheiro(d.ficheiro_path, { segundos: 6 * 3600 });
    else {
      const { data: s } = await db.storage.from('documentos').createSignedUrl(d.ficheiro_path, 6 * 3600);
      url = s?.signedUrl;
    }
    if (url) documentos.push({ id: d.id, titulo: d.titulo, formato: d.formato, desde_pagina: d.indice_pagina, url });
  }
  return NextResponse.json({ documentos });
}

export async function POST(request) {
  if (!(await autorizado(request))) return negado();
  const db = createServiceClient();
  const corpo = await request.json();
  const { acao, documento_id } = corpo;
  const { data: doc } = await db.from('documentos').select('id, empresa_id, titulo').eq('id', documento_id).maybeSingle();
  if (!doc) return NextResponse.json({ erro: 'Documento não existe.' }, { status: 404 });

  if (acao === 'inicio') {
    await db.from('produtos').delete().eq('documento_id', doc.id);
    await db.storage.from('documentos').remove(await listarIndice(db, doc));
    await db.from('documentos').update({ indice_estado: 'a_ler', indice_pagina: 0, indice_erro: null }).eq('id', doc.id);
    return NextResponse.json({ ok: true });
  }
  if (acao === 'fim') {
    await db.from('documentos').update({ indice_estado: 'feito', indexado_em: new Date().toISOString(), indice_erro: null }).eq('id', doc.id);
    return NextResponse.json({ ok: true });
  }
  if (acao === 'erro') {
    await db.from('documentos').update({ indice_estado: 'erro', indice_erro: String(corpo.mensagem || '').slice(0, 500) }).eq('id', doc.id);
    return NextResponse.json({ ok: true });
  }
  if (acao !== 'itens') return NextResponse.json({ erro: 'Ação desconhecida.' }, { status: 400 });

  const itens = (corpo.itens || []).slice(0, 24);
  const entradas = itens.map((it) => {
    const texto = (it.texto || '').replace(/\s+/g, ' ').trim().slice(0, 6000);
    if (it.tipo === 'foto' || (it.tipo === 'pagina' && texto.length < 30)) return { imagem: it.imagem };
    return { texto: textoDeDocumento(doc.titulo, texto) };
  });
  let vetores;
  try {
    vetores = await embeddings(entradas);
  } catch (e) {
    return NextResponse.json({ erro: e.message }, { status: e instanceof LimiteIA ? 429 : 502 });
  }

  const linhas = [];
  for (let i = 0; i < itens.length; i++) {
    const it = itens[i];
    let foto_path = null;
    if (it.imagem) {
      foto_path = `${doc.empresa_id}/indice/${doc.id}/${it.pagina}-${it.tipo}-${it.n ?? i}.jpg`;
      const { error } = await db.storage.from('documentos')
        .upload(foto_path, Buffer.from(it.imagem, 'base64'), { contentType: 'image/jpeg', upsert: true });
      if (error) foto_path = null;
    }
    const texto = (it.texto || '').replace(/\s+/g, ' ').trim();
    linhas.push({
      empresa_id: doc.empresa_id, documento_id: doc.id, pagina: it.pagina || null, tipo: it.tipo,
      nome: it.tipo === 'linha' ? texto.slice(0, 200) : `${doc.titulo}${it.pagina ? ` — pág. ${it.pagina}` : ''}`,
      descricao: texto.slice(0, 4000) || null, referencia: it.referencia || null,
      foto_path, revisto: true, embedding: vetor(vetores[i]),
    });
  }
  const { error } = await db.from('produtos').insert(linhas);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (corpo.ate_pagina) await db.from('documentos').update({ indice_pagina: corpo.ate_pagina }).eq('id', doc.id);
  return NextResponse.json({ ok: true, gravados: linhas.length });
}

async function listarIndice(db, doc) {
  const pasta = `${doc.empresa_id}/indice/${doc.id}`;
  const { data } = await db.storage.from('documentos').list(pasta, { limit: 10000 });
  return (data || []).map((f) => `${pasta}/${f.name}`);
}
