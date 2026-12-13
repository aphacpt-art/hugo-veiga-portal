export default function Resultados({ resultados }) {
  return (
    <div className="grelha">
      {resultados.map((p) => (
        <a key={p.id} className="card doc produto resultado" href={p.link || '#'} target="_blank" rel="noopener">
          <div className="foto">{p.foto ? <img src={p.foto} alt={p.nome || p.documento} loading="lazy" /> : <span className="sem-foto">📄</span>}</div>
          <div className="info">
            {p.nome && <div className="titulo">{p.nome}</div>}
            <div className="marca">{p.marca}</div>
            <div className="muted" style={{ fontSize: 14 }}>
              {p.documento}{p.pagina ? ` · página ${p.pagina}` : ''}{p.referencia ? ` · Ref. ${p.referencia}` : ''}
            </div>
            <span className="btn">Ver no catálogo</span>
          </div>
        </a>
      ))}
    </div>
  );
}
