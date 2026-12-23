// Login para o acesso pela internet (VPS), no mesmo esquema do DarkLab:
// - Pedido que chega pelo Caddy (cabeçalho X-Faisca-Public, posto pelo próprio
//   Caddy): precisa de sessão.
// - Pedido direto em 127.0.0.1 (agentes na mesma VPS, ou o Faísca no PC): passa.
// A sessão dura 400 dias e renova sozinha: a senha é digitada uma vez por navegador.
// A senha fica só como hash (scrypt) em data/auth.json.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';

const FILE = path.join(store.DATA_DIR, 'auth.json');
const COOKIE = 'fa_sessao';
const MAX_AGE = 400 * 864e5;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

function load() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { hash: '', sessions: {} }; }
}
function save(a) {
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(a));
  fs.renameSync(FILE + '.tmp', FILE);
  try { fs.chmodSync(FILE, 0o600); } catch {}
}

export function setPassword(pw) {
  if (String(pw).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64);
  save({ hash: `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`, sessions: {} }); // trocar a senha encerra as sessões
}
const hasPassword = () => !!load().hash;
function checkPassword(pw) {
  const [alg, salt, hash] = load().hash.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const got = crypto.scryptSync(String(pw || ''), Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(got, Buffer.from(hash, 'hex'));
}

const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
function session(req) {
  const t = cookies(req)[COOKIE];
  if (!t || !/^[a-f0-9]{64}$/.test(t)) return null;
  const a = load();
  const s = a.sessions[sha(t)];
  if (!s || Date.now() - s.last > MAX_AGE) return null;
  return { token: t, key: sha(t), ...s };
}
const setCookie = (res, token) => res.append('Set-Cookie', `${COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE / 1000}; HttpOnly; Secure; SameSite=Lax`);

// Tentativas erradas: no máximo 10 a cada 15 minutos por endereço.
const fails = new Map();
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const blocked = (ip) => { const f = fails.get(ip); return f && f.n >= 10 && Date.now() - f.t < 15 * 60000; };
const fail = (ip) => { const f = fails.get(ip); fails.set(ip, f && Date.now() - f.t < 15 * 60000 ? { n: f.n + 1, t: f.t } : { n: 1, t: Date.now() }); };

const OPEN = new Set(['/privacidade.html', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/login', '/login.html', '/api/login', '/style.css', '/favicon.ico', '/manifest.webmanifest', '/icon.svg']);
export const isPublic = (req) => req.headers['x-faisca-public'] === '1';

export function middleware(req, res, next) {
  if (!isPublic(req)) return next();
  if (OPEN.has(req.path) || req.path.startsWith('/fonts/')) return next();
  const s = session(req);
  if (s) {
    if (Date.now() - s.last > 864e5) {
      const a = load();
      if (a.sessions[s.key]) { a.sessions[s.key].last = Date.now(); save(a); }
      setCookie(res, s.token);
    }
    return next();
  }
  if (req.path.startsWith('/api/') || req.path.startsWith('/media/') || req.path.startsWith('/files/')) return res.status(401).json({ error: 'Entre com a senha do Faísca.' });
  res.redirect(302, '/login?volta=' + encodeURIComponent(req.originalUrl));
}

export function routes(app, publicDir) {
  app.get('/login', (req, res) => res.sendFile('login.html', { root: publicDir, headers: { 'Cache-Control': 'no-store' } }));
  app.post('/api/login', (req, res) => {
    const ip = ipOf(req);
    if (blocked(ip)) return res.status(429).json({ error: 'Muitas tentativas. Espere 15 minutos.' });
    if (!hasPassword()) return res.status(503).json({ error: 'A senha ainda não foi definida no servidor.' });
    if (!checkPassword(req.body?.password)) { fail(ip); return res.status(401).json({ error: 'Senha incorreta.' }); }
    fails.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    const a = load();
    a.sessions[sha(token)] = { created: Date.now(), last: Date.now(), agent: String(req.headers['user-agent'] || '').slice(0, 200) };
    save(a);
    setCookie(res, token);
    res.json({ ok: true });
  });
  app.post('/api/logout', (req, res) => {
    const s = session(req);
    if (s) { const a = load(); delete a.sessions[s.key]; save(a); }
    res.append('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    res.json({ ok: true });
  });
}
