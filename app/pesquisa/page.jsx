import { getSessao } from '@/lib/supabase/server';
import { pesquisar } from '@/lib/pesquisa';
import Cabecalho from '@/components/Cabecalho';
import Pesquisa from '@/components/Pesquisa';
import Resultados from '@/components/Resultados';
import ResultadosFoto from '@/components/ResultadosFoto';
import CartaoDocumento from '@/components/CartaoDocumento';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const limpar = (s) => String(s).replace(/[%,()]/g, ' ').trim().slice(0, 100);

export default async function PaginaPesquisa({ searchParams }) {
  const { q: bruto = '', foto } = await searchParams;
  const q = limpar(bruto);
  const { supabase, admin, cliente } = await getSessao();
  let resultados = [], docs = [], erroIA = null;
  if (q && !foto) {
    const [r, d] = await Promise.all([
      pesquisar(supabase, { texto: q }),
      supabase.from('documentos').select('*').eq('ativo', true).ilike('titulo', `%${q}%`).limit(24),
    ]);
    resultados = r.resultados; erroIA = r.erroIA; docs = d.data || [];
    if (cliente) await supabase.from('atividade').insert({ cliente_id: cliente.id, acao: 'pesquisa', detalhe: { q } });
  }

  return (
    <>
      <Cabecalho admin={admin} />
      <main className="wrap">
        <Pesquisa q={foto ? '' : q} />
        {foto && <ResultadosFoto key={foto} />}
        {q && !foto && <h2>Resultados para “{q}”</h2>}
        {q && !foto && erroIA && admin && <p className="erro">Pesquisa inteligente indisponível: {erroIA}</p>}
        {q && !foto && !resultados.length && !docs.length && <p className="muted">Não encontrámos resultados nos catálogos a que tem acesso.</p>}
        {resultados.length > 0 && <Resultados resultados={resultados} />}
        {docs.length > 0 && (<>
          <h2>Documentos</h2>
          <div className="grelha">{docs.map((d) => <CartaoDocumento key={d.id} doc={d} />)}</div>
        </>)}
      </main>
    </>
  );
}
