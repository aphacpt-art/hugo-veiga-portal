import 'server-only';
import { embeddingPesquisa, vetor } from '@/lib/ia';

const limpar = (s) => String(s || '').replace(/[%,()]/g, ' ').trim().slice(0, 100);

// Pesquisa nos catálogos com a sessão do utilizador: a base de dados (RLS) só devolve
// produtos e documentos das marcas a que o cliente tem acesso.
export async function pesquisar(supabase, { texto, imagem, mime }) {
  const q = limpar(texto);
  let exatos = [];
  if (q && !imagem) {
    const padrao = `%${q}%`;
    const { data } = await supabase.from('produtos')
      .select('id, empresa_id, documento_id, pagina, tipo, nome, referencia, preco, foto_path')
      .or(`referencia.ilike.${padrao},descricao.ilike.${padrao}`).neq("tipo", "foto").limit(24);
    exatos = data || [];
  }

  let semelhantes = [], erroIA = null;
  try {
    const v = await embeddingPesquisa(imagem ? { imagem, mime } : { texto: q });
    const { data, error } = await supabase.rpc('pesquisar_produtos', { q: vetor(v), limite: 120 });
    if (error) throw error;
    semelhantes = data || [];
  } catch (e) {
    erroIA = e.message;
  }

  // Uma linha por página de catálogo (a melhor), fotos primeiro quando a pesquisa é por foto
  const vistos = new Set(), lista = [];
  for (const p of [...exatos, ...semelhantes]) {
    const k = p.tipo === 'linha' ? p.id : `${p.documento_id}:${p.pagina}`;
    if (vistos.has(k)) continue;
    vistos.add(k); lista.push(p);
    if (lista.length >= 30) break;
  }
  return { resultados: await enriquecer(supabase, lista), erroIA };
}

async function enriquecer(supabase, lista) {
  if (!lista.length) return [];
  const docIds = [...new Set(lista.map((p) => p.documento_id).filter(Boolean))];
  const empIds = [...new Set(lista.map((p) => p.empresa_id))];
  const fotos = lista.map((p) => p.foto_path).filter(Boolean);
  const [{ data: docs }, { data: emps }, urls] = await Promise.all([
    supabase.from('documentos').select('id, titulo, formato').in('id', docIds),
    supabase.from('empresas').select('id, nome').in('id', empIds),
    fotos.length ? supabase.storage.from('documentos').createSignedUrls(fotos, 3600) : Promise.resolve({ data: [] }),
  ]);
  const doc = Object.fromEntries((docs || []).map((d) => [d.id, d]));
  const emp = Object.fromEntries((emps || []).map((e) => [e.id, e.nome]));
  const url = Object.fromEntries((urls.data || []).filter((r) => r.signedUrl).map((r) => [r.path, r.signedUrl]));
  return lista.filter((p) => !p.documento_id || doc[p.documento_id]).map((p) => {
    const d = doc[p.documento_id];
    const link = d ? (d.formato === 'excel' ? `/ver/${d.id}` : `/documento/${d.id}?acao=ver${p.pagina ? `#page=${p.pagina}` : ''}`) : null;
    return {
      id: p.id, nome: p.tipo === 'linha' ? p.nome : null, referencia: p.referencia, preco: p.preco,
      foto: p.foto_path ? url[p.foto_path] || null : null,
      marca: emp[p.empresa_id] || '', documento: d?.titulo || '', pagina: p.pagina, link,
    };
  });
}
