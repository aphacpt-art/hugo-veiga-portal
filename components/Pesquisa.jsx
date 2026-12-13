'use client';
import { useRef, useState } from 'react';

// Reduz a fotografia no telemóvel antes de enviar (mais rápido e mais barato)
export async function reduzirFoto(ficheiro, max = 768) {
  const bmp = await createImageBitmap(ficheiro);
  const f = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

export default function Pesquisa({ q = '' }) {
  const ficheiro = useRef(null);
  const [aPreparar, setAPreparar] = useState(false);

  async function escolheuFoto(e) {
    const f = e.target.files?.[0]; if (!f) return;
    setAPreparar(true);
    try {
      sessionStorage.setItem('fotoPesquisa', await reduzirFoto(f));
      window.location.href = `/pesquisa?foto=${Date.now()}`;
    } catch {
      alert('Não foi possível ler esta fotografia. Experimente outra.');
      setAPreparar(false);
    }
  }

  return (
    <form action="/pesquisa" className="pesquisa card pad" role="search">
      <input name="q" defaultValue={q} placeholder="O que procura? Ex.: vela, buda dourado, ventoinha de teto" aria-label="Pesquisar produtos" />
      <button className="btn primario">Pesquisar</button>
      <button type="button" className="btn" onClick={() => ficheiro.current?.click()} disabled={aPreparar}
        title="Tire ou escolha uma fotografia de um produto">📷 {aPreparar ? 'A preparar…' : 'Foto'}</button>
      <input ref={ficheiro} type="file" accept="image/*" capture="environment" hidden onChange={escolheuFoto} />
    </form>
  );
}
