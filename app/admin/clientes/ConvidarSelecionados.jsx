'use client';

// Os clientes entram com e-mail + NIF: o estado mostra se já podem entrar
const estadoAcesso = (c) => c.estado === 'bloqueado' ? 'Bloqueado' : !c.nif ? 'Sem NIF (não consegue entrar)' : c.user_id ? 'Já entrou' : 'Pode entrar';

export default function ConvidarSelecionados({ clientes }) {
  const semNif = clientes.filter((c) => !c.nif).length;
  return (
    <>
      <div className="linha" style={{ marginBottom: 8 }}>
        <span className="muted">{clientes.length} cliente(s){semNif ? ` · ${semNif} sem NIF` : ''}</span>
      </div>
      <div className="card tabela-scroll">
        <table className="lista">
          <thead><tr><th>Nome</th><th>NIF</th><th>E-mail</th><th>Marcas</th><th>Acesso</th></tr></thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.id}>
                <td><a href={`/admin/clientes/${c.id}`}>{c.nome}</a>{c.empresa_cliente && <div className="muted">{c.empresa_cliente}</div>}</td>
                <td>{c.nif}</td><td>{c.email}</td>
                <td>{c.acessos?.[0]?.count ?? 0}</td>
                <td>{estadoAcesso(c)}</td>
              </tr>
            ))}
            {!clientes.length && <tr><td colSpan={5} className="muted">Sem clientes. Importe do HelloLeads ou crie um novo.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
