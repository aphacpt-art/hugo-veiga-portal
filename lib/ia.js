import 'server-only';
import { createServiceClient } from '@/lib/supabase/server';

// Pesquisa por texto e fotografia: "impressões digitais" (embeddings) do Google Gemini Embedding 2.
// Texto e imagens ficam no mesmo espaço, por isso "buda dourado" encontra a fotografia de um buda.
const MODELO = 'gemini-embedding-2';
export const DIMENSOES = 768;
const URL_API = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}`;

let chaveEmCache = null;
async function chave() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  if (chaveEmCache) return chaveEmCache;
  const { data, error } = await createServiceClient().rpc('config_privada', { p_chave: 'gemini_api_key' });
  if (error || !data) throw new Error('A pesquisa inteligente ainda não está configurada (falta a chave da Google).');
  chaveEmCache = data;
  return data;
}

export class LimiteIA extends Error {}

async function chamar(metodo, corpo) {
  const r = await fetch(`${URL_API}:${metodo}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': await chave() },
    body: JSON.stringify(corpo),
    cache: 'no-store',
  });
  if (r.status === 429) throw new LimiteIA('Limite de utilização da Google atingido. Tente daqui a pouco.');
  if (!r.ok) throw new Error(`Google respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// Uma entrada = { texto } ou { imagem: base64, mime }. Documentos levam prefixo de documento; pesquisas, de pesquisa.
function conteudo(e) {
  if (e.imagem) return { parts: [{ inline_data: { mime_type: e.mime || 'image/jpeg', data: e.imagem } }] };
  return { parts: [{ text: e.texto }] };
}

export const textoDePesquisa = (q) => `task: search result | query: ${q}`;
export const textoDeDocumento = (titulo, texto) => `title: ${titulo || 'none'} | text: ${texto}`;

export async function embeddings(entradas) {
  const res = [];
  // no máximo 6 imagens por pedido
  for (let i = 0; i < entradas.length; i += 6) {
    const lote = entradas.slice(i, i + 6);
    const j = await chamar('batchEmbedContents', {
      requests: lote.map((e) => ({ model: `models/${MODELO}`, content: conteudo(e), output_dimensionality: DIMENSOES })),
    });
    for (const emb of j.embeddings || []) res.push(emb.values);
  }
  if (res.length !== entradas.length) throw new Error('Resposta incompleta da Google.');
  return res;
}

export const vetor = (v) => `[${v.join(',')}]`;

export async function embeddingPesquisa({ texto, imagem, mime }) {
  const [v] = await embeddings([imagem ? { imagem, mime } : { texto: textoDePesquisa(texto) }]);
  return v;
}
