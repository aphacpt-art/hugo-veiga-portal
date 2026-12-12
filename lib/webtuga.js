import 'server-only';
import crypto from 'node:crypto';

// Links temporários para ficheiros guardados no alojamento Webtuga (ver webtuga/portal-ficheiros/f.php)
const base = () => process.env.WEBTUGA_FICHEIROS_URL;
const segredo = () => {
  const s = process.env.WEBTUGA_SEGREDO;
  if (!s || !base()) throw new Error('Falta configurar WEBTUGA_FICHEIROS_URL e WEBTUGA_SEGREDO.');
  return s;
};
const assinatura = (partes) => crypto.createHmac('sha256', segredo()).update(partes.join('|')).digest('hex');

export function linkFicheiro(path, { segundos = 600, descarregar = false, nome = '' } = {}) {
  const e = Math.floor(Date.now() / 1000) + segundos;
  const d = descarregar ? '1' : '0';
  const s = assinatura(['f', path, e, d, nome]);
  const q = new URLSearchParams({ a: 'f', p: path, e: String(e), d, n: nome, s });
  return `${base()}?${q}`;
}

export async function listarPasta(pasta) {
  const e = Math.floor(Date.now() / 1000) + 60;
  const s = assinatura(['l', pasta, e, '0', '']);
  const q = new URLSearchParams({ a: 'l', p: pasta, e: String(e), d: '0', n: '', s });
  const r = await fetch(`${base()}?${q}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Alojamento respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).ficheiros || [];
}

// Pedido assinado genérico ao f.php (usado na importação do Google Drive)
async function pedido(a, p, n = '', segundos = 120) {
  const e = Math.floor(Date.now() / 1000) + segundos;
  const s = assinatura([a, p, e, '0', n]);
  const q = new URLSearchParams({ a, p, e: String(e), d: '0', n, s });
  const r = await fetch(`${base()}?${q}`, { cache: 'no-store' });
  const txt = await r.text();
  if (!r.ok) throw new Error(`Alojamento (${r.status}): ${txt.slice(0, 300)}`);
  try { return JSON.parse(txt); } catch {
    throw new Error(`Resposta inesperada do alojamento (o f.php na Webtuga já foi substituído pelo novo?): ${txt.replace(/<[^>]+>/g, ' ').slice(0, 200)}`);
  }
}

export const listarDrive = async (pastaId) => (await pedido('dl', pastaId, '', 300)).ficheiros || [];
export const copiarDoDrive = (ficheiroId, destino) => pedido('dc', ficheiroId, destino, 900);
