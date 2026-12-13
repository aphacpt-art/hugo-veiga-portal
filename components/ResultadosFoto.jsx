'use client';
import { useEffect, useState } from 'react';
import Resultados from '@/components/Resultados';

export default function ResultadosFoto() {
  const [foto, setFoto] = useState(null);
  const [estado, setEstado] = useState('a procurar');
  const [resultados, setResultados] = useState([]);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const dataUrl = sessionStorage.getItem('fotoPesquisa');
    if (!dataUrl) { setEstado('sem foto'); return; }
    setFoto(dataUrl);
    fetch('/api/pesquisa-foto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imagem: dataUrl }) })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Erro na pesquisa.'); return j; })
      .then((j) => { setResultados(j.resultados || []); if (j.erroIA) setErro(j.erroIA); setEstado('pronto'); })
      .catch((e) => { setErro(e.message); setEstado('pronto'); });
  }, []);

  if (estado === 'sem foto') return <p className="muted">Carregue em 📷 Foto para tirar ou escolher uma fotografia.</p>;
  return (
    <>
      <div className="foto-pesquisa">
        {foto && <img src={foto} alt="A sua fotografia" />}
        <div>
          <h2 style={{ margin: 0 }}>Produtos parecidos com a sua fotografia</h2>
          {estado === 'a procurar' && <p className="muted">A procurar nos catálogos…</p>}
          {estado === 'pronto' && !erro && !resultados.length && <p className="muted">Não encontrámos produtos parecidos nos catálogos a que tem acesso.</p>}
          {erro && <p className="erro">{erro}</p>}
        </div>
      </div>
      {resultados.length > 0 && <Resultados resultados={resultados} />}
    </>
  );
}
