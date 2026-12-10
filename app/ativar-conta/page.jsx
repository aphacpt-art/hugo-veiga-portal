'use client';
import { useActionState } from 'react';
import { ativarConta } from './actions';

export default function AtivarConta() {
  const [estado, acao, aEnviar] = useActionState(ativarConta, {});

  if (estado.ok) return (
    <div className="entrar"><div className="card">
      <span className="marca">HUGO <span>VEIGA</span></span>
      <p><strong>Verifique o seu e-mail.</strong></p>
      <p>Enviámos um link para criar a sua password. Se não o encontrar, veja na pasta de spam ou promoções.</p>
      <a className="btn" href="/entrar">Voltar à entrada</a>
    </div></div>
  );

  return (
    <div className="entrar">
      <form className="card" action={acao}>
        <span className="marca">HUGO <span>VEIGA</span></span>
        <p className="muted" style={{ textAlign: 'center', marginTop: 0 }}>Ativar a minha conta</p>
        <p style={{ fontSize: 14 }}>Indique o e-mail com que nos compra e o NIF da sua empresa. Vai receber um e-mail para criar a sua password.</p>
        <label htmlFor="email">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        <label htmlFor="nif">NIF da empresa</label>
        <input id="nif" name="nif" inputMode="numeric" autoComplete="off" required />
        {estado.erro && <p className="erro" role="alert">{estado.erro}</p>}
        {estado.naoEncontrado && (
          <div className="erro" role="alert">
            <p style={{ margin: '0 0 8px' }}>Não encontrámos este e-mail na nossa lista de clientes. Confirme o e-mail ou peça-nos acesso.</p>
            <a className="btn" style={{ width: '100%' }} href="/solicitar-contacto">Solicitar contacto</a>
          </div>
        )}
        <button className="btn primario" style={{ width: '100%', marginTop: 16 }} disabled={aEnviar}>
          {aEnviar ? 'Aguarde…' : 'Ativar conta'}
        </button>
        <p style={{ textAlign: 'center', fontSize: 14, marginBottom: 0 }}>
          <a href="/entrar" style={{ color: 'var(--muted)' }}>Já tenho password</a>
        </p>
      </form>
    </div>
  );
}
