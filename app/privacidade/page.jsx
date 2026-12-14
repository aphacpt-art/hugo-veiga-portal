export const metadata = { title: 'Política de privacidade – Hugo Veiga' };

const EMPRESA = 'Apha Concept, Lda.';
const NIF = '517826780';
const EMAIL = 'comercial@hugoveiga.pt';

export default function Privacidade() {
  return (
    <main className="container" style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px', lineHeight: 1.6 }}>
      <a href="/" className="marca">HUGO <span>VEIGA</span></a>
      <h1>Política de privacidade</h1>
      <p className="muted">Aplica-se ao site www.hugoveiga.pt e à app Android “Hugo Veiga”.</p>

      <h2>Quem é responsável pelos dados</h2>
      <p>{EMPRESA}, NIF {NIF}. Contacto: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p>

      <h2>Que dados tratamos</h2>
      <ul>
        <li><strong>Clientes com acesso:</strong> nome, e-mail e NIF da empresa, usados para entrar no portal e mostrar as marcas a que cada cliente tem acesso.</li>
        <li><strong>Pedidos de contacto:</strong> nome, empresa, NIF, e-mail, telefone e mensagem que nos envia no formulário “Solicitar contacto”, usados só para responder ao pedido.</li>
        <li><strong>Sessão:</strong> cookies técnicos necessários para manter a sessão iniciada. Não usamos cookies de publicidade nem de análise.</li>
      </ul>

      <h2>Para que usamos os dados</h2>
      <p>Para dar acesso aos catálogos e tabelas de preços das marcas representadas e para o contacto comercial. Não vendemos nem cedemos os dados a terceiros para fins de marketing.</p>

      <h2>Onde ficam os dados</h2>
      <p>Os dados são guardados em fornecedores de serviços que os tratam por nossa conta: Supabase (base de dados, servidores na União Europeia), Vercel (alojamento do site) e Webtuga (alojamento dos ficheiros dos catálogos).</p>

      <h2>Durante quanto tempo</h2>
      <p>Enquanto mantivermos relação comercial consigo ou até pedir que os apaguemos, salvo obrigação legal de os guardar por mais tempo.</p>

      <h2>Os seus direitos</h2>
      <p>Pode pedir acesso, correção ou eliminação dos seus dados, ou opor-se ao seu tratamento, escrevendo para <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Pode também apresentar reclamação à Comissão Nacional de Proteção de Dados (www.cnpd.pt).</p>

      <h2>Apagar a conta</h2>
      <p>Para apagar o seu acesso e os seus dados, envie um e-mail para <a href={`mailto:${EMAIL}`}>{EMAIL}</a> a pedir a eliminação da conta. Tratamos o pedido no prazo máximo de 30 dias.</p>

      <p className="muted" style={{ marginTop: 32 }}>Última atualização: 14 de dezembro de 2026.</p>
    </main>
  );
}
