// Conta: login com Google, chave das anotações e gravação no Firebase.
//
// Cada pessoa tem uma chave própria, criada no aparelho dela no primeiro acesso.
// A chave fica guardada no espaço oculto que este site tem no Google Drive da pessoa (appDataFolder),
// que só ela alcança, entrando com a conta Google dela. O dono do site não tem acesso a esse espaço.
// As anotações são cifradas no aparelho (AES-GCM, 256 bits) antes de ir para o Firebase.
import { firebaseConfig } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const ESCOPO = 'https://www.googleapis.com/auth/drive.appdata';
const ARQUIVO = 'segue-me-chave.json';
let A, auth, chave = null;
export const eu = { uid: null, nome: '', email: '', dono: false, soAqui: false, temChave: false };

export class Falha extends Error { constructor(tipo, msg) { super(msg || tipo); this.tipo = tipo; } }

/* ---------- utilidades ---------- */
const b64 = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const de64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const guardar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };
const pegar = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function cofre(modo, f) { // a chave fica no IndexedDB deste aparelho, para não pedir login todo dia
  return new Promise((ok, no) => {
    const a = indexedDB.open('segue-me', 1);
    a.onupgradeneeded = () => a.result.createObjectStore('chaves');
    a.onerror = () => no(a.error);
    a.onsuccess = () => { const t = a.result.transaction('chaves', modo), r = f(t.objectStore('chaves')); t.oncomplete = () => { a.result.close(); ok(r.result); }; t.onerror = () => no(t.error); };
  });
}

/* ---------- cifra ---------- */
const importar = (bruta) => crypto.subtle.importKey('raw', bruta, 'AES-GCM', true, ['encrypt', 'decrypt']);
async function marcaDe(k) { return b64(await crypto.subtle.digest('SHA-256', await crypto.subtle.exportKey('raw', k))).slice(0, 16); }
const contexto = (id, campo) => new TextEncoder().encode(`${eu.uid}/${id}/${campo}`);
async function cifrar(id, campo, valor) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: contexto(id, campo) }, chave, new TextEncoder().encode(JSON.stringify(valor)));
  return `1.${b64(iv)}.${b64(c)}`;
}
async function decifrar(id, campo, txt) {
  const [v, iv, c] = String(txt).split('.');
  if (v !== '1') throw new Falha('formato');
  const t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: de64(iv), additionalData: contexto(id, campo) }, chave, de64(c));
  return JSON.parse(new TextDecoder().decode(t));
}

/* ---------- Firebase (REST, para não ocupar conexões permanentes) ---------- */
async function api(metodo, caminho, corpo) {
  const t = await auth.currentUser.getIdToken();
  let r;
  try { r = await fetch(`${firebaseConfig.databaseURL}/segueme/${caminho}.json?auth=${t}${metodo === 'GET' ? '' : '&print=silent'}`, { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); } catch { throw new Falha('rede'); }
  if (r.status === 401 || r.status === 403) throw new Falha('negado');
  if (!r.ok) throw new Falha('rede');
  return metodo === 'GET' ? r.json() : null;
}
const minha = (c) => `pessoas/${eu.uid}/${c}`;

/* ---------- chave no Google Drive da pessoa ---------- */
async function drive(token, url, op = {}) {
  let r;
  try { r = await fetch('https://www.googleapis.com/' + url, { ...op, headers: { Authorization: 'Bearer ' + token, ...op.headers } }); } catch { throw new Falha('rede'); }
  if (r.ok) return r.json();
  const t = await r.text().catch(() => '');
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/i.test(t)) throw new Falha('config', 'Falta ativar a Google Drive API no projeto.');
  if (r.status === 401 || r.status === 403) throw new Falha('permissao');
  throw new Falha('rede');
}
const listar = async (token) => (await drive(token, `drive/v3/files?spaces=appDataFolder&orderBy=createdTime&fields=files(id,createdTime)&q=${encodeURIComponent(`name='${ARQUIVO}'`)}`)).files || [];
const baixar = async (token, id) => importar(de64((await drive(token, `drive/v3/files/${id}?alt=media`)).k));
async function subir(token, k) {
  const lim = 'segueme' + Date.now(), corpo = [`--${lim}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify({ name: ARQUIVO, parents: ['appDataFolder'] }), `--${lim}`, 'Content-Type: application/json', '', JSON.stringify({ k: b64(await crypto.subtle.exportKey('raw', k)) }), `--${lim}--`].join('\r\n');
  await drive(token, 'upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${lim}` }, body: corpo });
}
async function buscarChave(token, nova) {
  let fs = await listar(token), k;
  if (fs.length) k = await baixar(token, fs[0].id);
  else {
    const local = await cofre('readonly', (s) => s.get(eu.uid)).catch(() => null);
    if (!local && !nova && await api('GET', minha('chave'))) throw new Falha('perdida');
    await subir(token, local || await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']));
    fs = await listar(token); // se dois aparelhos criaram ao mesmo tempo, vale a mais antiga
    k = await baixar(token, fs[0].id);
  }
  await cofre('readwrite', (s) => s.put(k, eu.uid));
  chave = k; eu.temChave = true; eu.soAqui = false; guardar('segueme:soaqui:' + eu.uid, null);
  await api('PUT', minha('chave'), await marcaDe(k));
}

/* ---------- entrada ---------- */
function assumir(u) { Object.assign(eu, { uid: u.uid, nome: u.displayName || '', email: u.email || '', dono: false, temChave: false, soAqui: pegar('segueme:soaqui:' + u.uid) === '1' }); chave = null; }
export async function preparar() {
  if (!firebaseConfig?.apiKey) throw new Falha('config', 'Falta a configuração do Firebase.');
  const [{ initializeApp }, mod] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`)]).catch(() => { throw new Falha('rede'); });
  A = mod;
  auth = A.getAuth(initializeApp(firebaseConfig, 'segue-me')); // nome próprio: não mistura com o login dos jogos, que ficam no mesmo endereço
  auth.languageCode = 'pt-BR';
  await auth.authStateReady();
  const u = auth.currentUser;
  if (!u || u.isAnonymous) return false;
  assumir(u);
  chave = await cofre('readonly', (s) => s.get(u.uid)).catch(() => null) || null;
  eu.temChave = !!chave;
  return true;
}
let ultimoToken = null;
export async function entrar() {
  if (!auth) throw new Falha('config', 'Falta a configuração do Firebase.');
  const p = new A.GoogleAuthProvider();
  p.addScope(ESCOPO);
  if (eu.email) p.setCustomParameters({ login_hint: eu.email });
  let r;
  try { r = await A.signInWithPopup(auth, p); } catch (e) {
    if (/popup-closed|cancelled-popup|user-cancelled/.test(e.code)) throw new Falha('desistiu');
    if (/popup-blocked|operation-not-supported|web-storage-unsupported/.test(e.code)) throw new Falha('navegador');
    if (/operation-not-allowed|unauthorized-domain|configuration-not-found/.test(e.code)) throw new Falha('config', 'Falta liberar o login com Google no Firebase.');
    throw new Falha('rede');
  }
  assumir(r.user);
  ultimoToken = A.GoogleAuthProvider.credentialFromResult(r)?.accessToken;
  await buscarChave(ultimoToken);
}
export const chaveNova = () => buscarChave(ultimoToken, true);
export function soNesteAparelho() { eu.soAqui = true; guardar('segueme:soaqui:' + eu.uid, '1'); }
export async function sair() {
  await cofre('readwrite', (s) => s.delete(eu.uid)).catch(() => {});
  try { Object.keys(localStorage).filter((k) => k.startsWith('segueme:rasc:')).forEach((k) => localStorage.removeItem(k)); } catch { /* sem armazenamento */ }
  await A.signOut(auth); location.hash = ''; location.reload();
}
export async function apagarTudo() {
  await api('DELETE', `pessoas/${eu.uid}`);
  try { Object.keys(localStorage).filter((k) => k.startsWith('segueme:')).forEach((k) => localStorage.removeItem(k)); } catch { /* sem armazenamento */ }
  await A.deleteUser(auth.currentUser).catch(() => {}); // o Google só deixa apagar o login logo depois de entrar; os dados já foram
  await sair();
}

/* ---------- dados da pessoa ---------- */
export async function carregar(inicioPadrao) {
  const d = await api('GET', minha('progresso')), i = await api('GET', minha('inicio'));
  eu.dono = await api('GET', 'dono').then((v) => v === eu.uid, () => false);
  const inicio = i || inicioPadrao(eu.dono);
  if (!i) await api('PUT', minha('inicio'), inicio);
  return { progresso: d || {}, inicio };
}
export const lerProgresso = async () => await api('GET', minha('progresso')) || {};
export async function gravarProgresso(c) { const p = {}; for (const g in c) for (const k in c[g]) p[`${g}/${k}`] = c[g][k]; await api('PATCH', minha('progresso'), p); }
const AQUI = (id) => `segueme:aqui:${eu.uid}:${id}`;
export let ilegiveis = 0;
async function abrir(id, o) { const n = {}; for (const c in o || {}) try { n[c] = await decifrar(id, c, o[c]); } catch { ilegiveis++; } return n; }
export async function lerNota(id) { if (eu.soAqui) return JSON.parse(pegar(AQUI(id)) || '{}'); return abrir(id, await api('GET', minha('notas/' + id))); }
export async function lerNotas() {
  const s = {};
  if (eu.soAqui) { const p = AQUI(''); for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(p)) s[k.slice(p.length)] = JSON.parse(localStorage.getItem(k)); } return s; }
  ilegiveis = 0;
  const t = await api('GET', minha('notas')) || {};
  await Promise.all(Object.keys(t).map(async (id) => { s[id] = await abrir(id, t[id]); }));
  return s;
}
export async function gravarNota(id, campos) {
  if (eu.soAqui) { localStorage.setItem(AQUI(id), JSON.stringify({ ...JSON.parse(pegar(AQUI(id)) || '{}'), ...campos })); return; }
  const p = {};
  for (const c in campos) p[c] = campos[c] === '' ? null : await cifrar(id, c, campos[c]);
  await api('PATCH', minha('notas/' + id), p);
}
/* leva para a conta o que foi escrito só neste aparelho, depois que a pessoa libera a permissão */
export async function levarParaConta() { const p = AQUI(''); for (const k of Object.keys(localStorage).filter((x) => x.startsWith(p))) { await gravarNota(k.slice(p.length), JSON.parse(localStorage.getItem(k))); localStorage.removeItem(k); } }

/* ---------- só do dono ---------- */
export async function virarDono(inicio) { await api('PUT', 'dono', eu.uid); eu.dono = true; await api('PUT', minha('inicio'), inicio); }
export const gravarRitmo = (feitos, iniciados) => api('PUT', 'ritmo', { feitos, iniciados: iniciados.join(',').slice(0, 200) });
export const lerPedidos = async () => await api('GET', 'pedidos') || {};
export const pedir = (texto) => api('PUT', `pedidos/p${Date.now()}`, { texto, em: new Date().toISOString() });
export { espera };
