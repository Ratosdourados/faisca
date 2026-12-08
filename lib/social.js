// Instagram, Facebook e TikTok: login OAuth dos perfis e publicação de vídeos (Reels / TikTok)
// a partir do arquivo mp4 local. Só usa módulos nativos do Node + fetch global.
//
// Fluxos de login suportados:
//  - 'facebook'        → Facebook Login (Páginas). Redirect http://localhost:4777/... (só em modo Desenvolvimento do app Meta).
//  - 'instagram'       → Facebook Login (conta profissional do Instagram vinculada a uma Página). Mesmo redirect.
//  - 'instagram_login' → "Instagram API com login do Instagram" (sem Página). A Meta exige redirect https,
//                        então o usuário cola de volta a URL final (fluxo "colar o código").
//  - 'tiktok'          → Login Kit para Desktop (PKCE, redirect http://127.0.0.1:4777/...).
// Os perfis gerados sempre têm platform 'facebook' | 'instagram' | 'tiktok'; auth.via diz o tipo de login.
//
// Nunca registre tokens em log: as mensagens de erro abaixo não incluem tokens nem URLs com tokens.
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as store from './store.js';

const GRAPH_VERSION = 'v27.0';
const FB_GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const IG_GRAPH = `https://graph.instagram.com/${GRAPH_VERSION}`;
const TT_API = 'https://open.tiktokapis.com/v2';

// Caminho de callback que o server.js deve atender (GET): /api/social/callback/:platform
export const CALLBACK_PATH = '/api/social/callback';
// Redirect padrão do login do Instagram (https obrigatório): nada responde nesse endereço;
// o navegador mostra erro de conexão e o usuário copia a URL da barra de endereços.
export const DEFAULT_IG_PASTE_REDIRECT = 'https://localhost/faisca-instagram/';

export const CONFIG_KEYS = [
  'metaAppId',
  'metaAppSecret',
  'metaConfigId', // opcional: ID de configuração do "Facebook Login for Business"
  'metaRedirectUri', // opcional: substitui o redirect padrão do Facebook Login (se não apontar para o Faísca → fluxo colar)
  'instagramAppId', // opcional: só para o login direto do Instagram (sem Página do Facebook)
  'instagramAppSecret',
  'instagramRedirectUri', // opcional: padrão https://localhost/faisca-instagram/
  'tiktokClientKey',
  'tiktokClientSecret',
  'tiktokAudited', // 'sim'/'true' depois que o app passar na auditoria do TikTok
];

export const CONFIG_FIELDS = [
  { key: 'metaAppId', label: 'Meta: ID do app', secret: false },
  { key: 'metaAppSecret', label: 'Meta: Chave secreta do app', secret: true },
  { key: 'metaConfigId', label: 'Meta: ID de configuração (Facebook Login for Business) — opcional', secret: false, optional: true },
  { key: 'metaRedirectUri', label: 'Meta: URI de redirecionamento personalizada — opcional', secret: false, optional: true },
  { key: 'instagramAppId', label: 'Instagram (login direto): ID do app do Instagram — opcional', secret: false, optional: true },
  { key: 'instagramAppSecret', label: 'Instagram (login direto): Chave secreta do app do Instagram — opcional', secret: true, optional: true },
  { key: 'instagramRedirectUri', label: 'Instagram (login direto): URI de redirecionamento — opcional', secret: false, optional: true },
  { key: 'tiktokClientKey', label: 'TikTok: Client key', secret: false },
  { key: 'tiktokClientSecret', label: 'TikTok: Client secret', secret: true },
  { key: 'tiktokAudited', label: 'TikTok: app já aprovado na auditoria (permite vídeos públicos)', secret: false, optional: true, boolean: true },
];

const cfg = () => store.config() || {};
const truthy = (v) => v === true || /^(1|true|sim|yes|on)$/i.test(String(v || '').trim());

const META_SCOPES = {
  facebook: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'business_management'],
  instagram: ['pages_show_list', 'pages_read_engagement', 'business_management', 'instagram_basic', 'instagram_content_publish'],
};
const IG_LOGIN_SCOPES = ['instagram_business_basic', 'instagram_business_content_publish'];
const TT_SCOPES = ['user.info.basic', 'video.publish'];

// ---------- configuração ----------
export function configured(platform) {
  const c = cfg();
  switch (platform) {
    case 'facebook':
      return !!(c.metaAppId && c.metaAppSecret);
    case 'instagram':
      return !!((c.metaAppId && c.metaAppSecret) || (c.instagramAppId && c.instagramAppSecret));
    case 'instagram_login':
      return !!(c.instagramAppId && c.instagramAppSecret);
    case 'tiktok':
      return !!(c.tiktokClientKey && c.tiktokClientSecret);
    default:
      return false;
  }
}

// URI de callback a usar para cada fluxo e se o usuário precisa colar a URL final de volta no app.
// origin = endereço do servidor do Faísca (padrão http://127.0.0.1:4777).
export function redirectFor(platform, origin = 'http://127.0.0.1:4777') {
  const c = cfg();
  const o = new URL(origin);
  const port = o.port || '4777';
  let uri;
  if (platform === 'facebook' || platform === 'instagram') {
    // A Meta só libera http em "localhost" (modo Desenvolvimento). Usamos localhost, não 127.0.0.1.
    uri = c.metaRedirectUri || `http://localhost:${port}${CALLBACK_PATH}/meta`;
  } else if (platform === 'instagram_login') {
    uri = c.instagramRedirectUri || DEFAULT_IG_PASTE_REDIRECT;
  } else if (platform === 'tiktok') {
    uri = `http://127.0.0.1:${port}${CALLBACK_PATH}/tiktok`;
  } else {
    throw new Error(`Plataforma desconhecida: ${platform}`);
  }
  let paste = true;
  try {
    const u = new URL(uri);
    paste = !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && (u.port || '80') === port);
  } catch {}
  return { redirectUri: uri, paste };
}

// ---------- estado pendente do OAuth (state → verificador PKCE, redirect) ----------
const pending = new Map();
function prunePending() {
  const old = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of pending) if (v.created < old) pending.delete(k);
}

const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function authUrl(platform, { state, redirectUri } = {}) {
  prunePending();
  if (!state) state = b64url(crypto.randomBytes(18));
  const c = cfg();
  const redir = platform === 'instagram_login' ? redirectFor(platform).redirectUri : redirectUri || redirectFor(platform).redirectUri;
  const entry = { platform, redirectUri: redir, created: Date.now() };

  if (platform === 'facebook' || platform === 'instagram') {
    if (!c.metaAppId || !c.metaAppSecret) throw new Error('Configure o ID do app e a chave secreta da Meta em Configurações.');
    const p = new URLSearchParams({ client_id: c.metaAppId, redirect_uri: redir, state, response_type: 'code' });
    if (c.metaConfigId) p.set('config_id', c.metaConfigId);
    else p.set('scope', META_SCOPES[platform].join(','));
    pending.set(state, entry);
    return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${p}`;
  }
  if (platform === 'instagram_login') {
    if (!c.instagramAppId || !c.instagramAppSecret) throw new Error('Configure o ID e a chave secreta do app do Instagram em Configurações.');
    const p = new URLSearchParams({
      client_id: c.instagramAppId,
      redirect_uri: redir,
      response_type: 'code',
      scope: IG_LOGIN_SCOPES.join(','),
      state,
      enable_fb_login: '0',
      force_reauth: 'true',
    });
    pending.set(state, entry);
    return `https://www.instagram.com/oauth/authorize?${p}`;
  }
  if (platform === 'tiktok') {
    if (!c.tiktokClientKey || !c.tiktokClientSecret) throw new Error('Configure o Client key e o Client secret do TikTok em Configurações.');
    // PKCE do Login Kit para Desktop: o code_challenge é o SHA-256 em HEX (não base64url).
    const verifier = b64url(crypto.randomBytes(48)).slice(0, 64);
    const challenge = crypto.createHash('sha256').update(verifier).digest('hex');
    entry.verifier = verifier;
    pending.set(state, entry);
    const p = new URLSearchParams({
      client_key: c.tiktokClientKey,
      scope: TT_SCOPES.join(','),
      response_type: 'code',
      redirect_uri: redir,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      disable_auto_auth: '1',
    });
    return `https://www.tiktok.com/v2/auth/authorize/?${p}`;
  }
  throw new Error(`Plataforma desconhecida: ${platform}`);
}

// Aceita o código puro ou a URL inteira colada da barra de endereços.
export function parseCallbackInput(input) {
  const s = String(input || '').trim();
  const out = { code: '', state: '', error: '' };
  if (!s) return out;
  if (/[?&#]code=|[?&#]error/.test(s) || /^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s.startsWith('http') ? s : `http://x/?${s.replace(/^[?#]/, '')}`);
      const q = new URLSearchParams(u.search);
      const h = new URLSearchParams(u.hash.replace(/^#/, ''));
      out.code = q.get('code') || h.get('code') || '';
      out.state = q.get('state') || h.get('state') || '';
      out.error = q.get('error_description') || q.get('error_message') || q.get('error') || '';
    } catch {}
  } else out.code = s;
  out.code = out.code.replace(/#_?$/, '').trim();
  return out;
}

// ---------- utilitários HTTP ----------
function metaError(j, status, ctx) {
  const er = j?.error || {};
  const code = +er.code || 0;
  const sub = +er.error_subcode || 0;
  const raw = er.error_user_msg || er.message || `HTTP ${status}`;
  let msg;
  if (code === 190 || code === 102 || code === 463 || code === 467 || sub === 463 || sub === 460)
    msg = 'O acesso expirou ou foi revogado. Reconecte o perfil em Perfis.';
  else if (code === 10 || (code >= 200 && code <= 299))
    msg = `Permissão ausente (${raw}). Reconecte o perfil e aceite todas as permissões pedidas; confira se o app da Meta tem essas permissões adicionadas.`;
  else if (code === 4 || code === 17 || code === 32 || code === 613 || sub === 2207042)
    msg = 'Limite de publicações/chamadas atingido. Tente de novo mais tarde (o Instagram permite 100 posts por API em 24 h).';
  else if (sub === 2207026 || sub === 2207004 || /format|aspect ratio|duration/i.test(raw))
    msg = `O vídeo não foi aceito (formato, proporção ou duração): ${raw}`;
  else if (/business|professional|creator/i.test(raw) && /account/i.test(raw))
    msg = 'A conta do Instagram precisa ser profissional (Empresa ou Criador de conteúdo).';
  else msg = raw;
  const e = new Error(`${ctx}: ${msg}`);
  e.status = status;
  e.code = code;
  e.subcode = sub;
  return e;
}

async function jfetch(url, opts = {}, ctx = 'Meta') {
  const r = await fetch(url, opts);
  const text = await r.text();
  let j = {};
  try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text.slice(0, 300) }; }
  if (!r.ok || j.error) {
    if (ctx === 'TikTok') throw ttError(j, r.status);
    if (j.error_type || j.error_message) throw new Error(`${ctx}: ${j.error_message || j.error_type}`); // api.instagram.com
    throw metaError(j, r.status, ctx);
  }
  return j;
}

const form = (obj) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  return p;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- duração do mp4 (lê a caixa mvhd, sem ffprobe) ----------
export function mp4Duration(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const hdr = Buffer.alloc(16);
    let pos = 0;
    while (pos + 8 <= size) {
      fs.readSync(fd, hdr, 0, 16, pos);
      let len = hdr.readUInt32BE(0);
      const type = hdr.toString('latin1', 4, 8);
      let hlen = 8;
      if (len === 1) { len = Number(hdr.readBigUInt64BE(8)); hlen = 16; } else if (len === 0) len = size - pos;
      if (len < hlen) return null;
      if (type === 'moov') {
        const body = Buffer.alloc(Math.min(len - hlen, 64 * 1024 * 1024));
        fs.readSync(fd, body, 0, body.length, pos + hlen);
        let p = 0;
        while (p + 8 <= body.length) {
          const l = body.readUInt32BE(p);
          if (body.toString('latin1', p + 4, p + 8) === 'mvhd') {
            const v = body[p + 8];
            const ts = v === 1 ? body.readUInt32BE(p + 28) : body.readUInt32BE(p + 20);
            const du = v === 1 ? Number(body.readBigUInt64BE(p + 32)) : body.readUInt32BE(p + 24);
            return ts ? du / ts : null;
          }
          if (l < 8) break;
          p += l;
        }
        return null;
      }
      pos += len;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
  }
}

function checkFile(file, { min = 3, max, label }) {
  if (!file || !fs.existsSync(file)) throw new Error('Arquivo de vídeo não encontrado. Renderize o vídeo antes de publicar.');
  const size = fs.statSync(file).size;
  const dur = mp4Duration(file);
  const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);
  if (dur != null && max && dur > max + 0.5) throw new Error(`Vídeo longo demais para ${label}: ${fmt(dur)} (máximo ${fmt(max)}).`);
  if (dur != null && dur < min) throw new Error(`Vídeo curto demais para ${label}: ${fmt(dur)} (mínimo ${min} s).`);
  return { size, dur };
}

const progress = (fn, pct, message) => { try { fn?.(Math.max(0, Math.min(100, Math.round(pct))), message); } catch {} };

// ---------- callback do OAuth ----------
export async function handleCallback(platform, { code, state, redirectUri } = {}) {
  const parsed = parseCallbackInput(code);
  if (parsed.error) throw new Error(`Login cancelado ou recusado: ${parsed.error}`);
  code = parsed.code;
  state = state || parsed.state;
  if (!code) throw new Error('Código de autorização não encontrado. Cole a URL completa da barra de endereços.');
  prunePending();
  const entry = state ? pending.get(state) : null;
  if (state && !entry) throw new Error('Este login expirou ou não foi iniciado por este Faísca. Clique em Conectar de novo.');
  if (state) pending.delete(state);
  if (platform === 'meta') platform = entry?.platform || 'facebook'; // rota /api/social/callback/meta
  if (entry && entry.platform !== platform && !(['facebook', 'instagram'].includes(entry.platform) && ['facebook', 'instagram'].includes(platform)))
    throw new Error('O login retornado não corresponde à plataforma escolhida. Tente de novo.');
  const redir = entry?.redirectUri || redirectUri || redirectFor(platform).redirectUri;

  if (platform === 'facebook' || platform === 'instagram') return metaCallback(entry?.platform || platform, code, redir);
  if (platform === 'instagram_login') return igLoginCallback(code, redir);
  if (platform === 'tiktok') {
    if (!entry?.verifier) throw new Error('Sessão de login do TikTok não encontrada (o Faísca foi reiniciado?). Clique em Conectar de novo.');
    return tiktokCallback(code, redir, entry.verifier);
  }
  throw new Error(`Plataforma desconhecida: ${platform}`);
}

// Facebook Login → token de usuário de longa duração → Páginas (tokens de Página não expiram) e IGs vinculados.
async function metaCallback(platform, code, redirectUri) {
  const c = cfg();
  const short = await jfetch(`${FB_GRAPH}/oauth/access_token?${form({ client_id: c.metaAppId, client_secret: c.metaAppSecret, redirect_uri: redirectUri, code })}`, {}, 'Login da Meta');
  const long = await jfetch(`${FB_GRAPH}/oauth/access_token?${form({ grant_type: 'fb_exchange_token', client_id: c.metaAppId, client_secret: c.metaAppSecret, fb_exchange_token: short.access_token })}`, {}, 'Login da Meta');
  const userToken = long.access_token;
  const userExpires = long.expires_in ? Date.now() + long.expires_in * 1000 : null;

  const perms = await jfetch(`${FB_GRAPH}/me/permissions?access_token=${encodeURIComponent(userToken)}`, {}, 'Meta');
  const granted = new Set((perms.data || []).filter((p) => p.status === 'granted').map((p) => p.permission));
  const canFb = granted.has('pages_manage_posts');
  const canIg = granted.has('instagram_content_publish');
  if (!canFb && !canIg)
    throw new Error(platform === 'instagram'
      ? 'Permissão "instagram_content_publish" não concedida. Reconecte e marque todas as permissões (e as Páginas/contas) pedidas.'
      : 'Permissão "pages_manage_posts" não concedida. Reconecte e marque todas as permissões (e as Páginas) pedidas.');

  const fields = 'id,name,access_token,tasks,picture{url},instagram_business_account{id,username,name,profile_picture_url}';
  const pages = [];
  let url = `${FB_GRAPH}/me/accounts?fields=${encodeURIComponent(fields)}&limit=100&access_token=${encodeURIComponent(userToken)}`;
  for (let i = 0; url && i < 10; i++) {
    const j = await jfetch(url, {}, 'Meta');
    pages.push(...(j.data || []));
    url = j.paging?.next || null;
  }
  if (!pages.length) throw new Error('Nenhuma Página do Facebook foi liberada para o app. Reconecte e selecione suas Páginas (e a conta do Instagram) na janela da Meta.');

  const accounts = [];
  for (const pg of pages) {
    if (!pg.access_token) continue;
    const base = { via: 'facebook_login', pageId: pg.id, pageName: pg.name, pageToken: pg.access_token, userToken, userExpires, connectedAt: Date.now() };
    const canCreate = !pg.tasks || pg.tasks.includes('CREATE_CONTENT') || pg.tasks.includes('MANAGE');
    if (canFb && canCreate)
      accounts.push({ platform: 'facebook', name: pg.name, handle: pg.name, avatar: pg.picture?.data?.url || null, auth: { ...base } });
    const ig = pg.instagram_business_account;
    if (canIg && ig?.id)
      accounts.push({
        platform: 'instagram',
        name: ig.name || ig.username,
        handle: ig.username ? `@${ig.username}` : ig.id,
        avatar: ig.profile_picture_url || null,
        auth: { ...base, igUserId: ig.id, username: ig.username },
      });
  }
  if (!accounts.length) {
    if (platform === 'instagram' || (canIg && !canFb))
      throw new Error('Nenhuma conta profissional do Instagram vinculada às Páginas liberadas. A conta do Instagram precisa ser profissional (Empresa ou Criador) e estar vinculada a uma Página do Facebook — ou use o login direto do Instagram.');
    throw new Error('Você não tem permissão de criar conteúdo nas Páginas liberadas.');
  }
  return accounts;
}

// Instagram API com login do Instagram (sem Página). Token de longa duração = 60 dias, renovável.
async function igLoginCallback(code, redirectUri) {
  const c = cfg();
  const short = await jfetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({ client_id: c.instagramAppId, client_secret: c.instagramAppSecret, grant_type: 'authorization_code', redirect_uri: redirectUri, code }),
  }, 'Login do Instagram');
  const s = short.data?.[0] || short;
  const perms = String(s.permissions || '');
  if (perms && !perms.includes('instagram_business_content_publish'))
    throw new Error('Permissão de publicar conteúdo não concedida. Reconecte e aceite todas as permissões.');
  const long = await jfetch(`${IG_GRAPH.replace(`/${GRAPH_VERSION}`, '')}/access_token?${form({ grant_type: 'ig_exchange_token', client_secret: c.instagramAppSecret, access_token: s.access_token })}`, {}, 'Login do Instagram');
  const token = long.access_token;
  const me = await jfetch(`${IG_GRAPH}/me?fields=id,user_id,username,name,profile_picture_url,account_type&access_token=${encodeURIComponent(token)}`, {}, 'Instagram');
  if (me.account_type && !['BUSINESS', 'MEDIA_CREATOR'].includes(me.account_type))
    throw new Error('A conta do Instagram precisa ser profissional (Empresa ou Criador de conteúdo). Mude em Configurações do Instagram → Tipo de conta.');
  return [{
    platform: 'instagram',
    name: me.name || me.username,
    handle: me.username ? `@${me.username}` : String(me.id),
    avatar: me.profile_picture_url || null,
    auth: {
      via: 'instagram_login',
      igUserId: String(me.id || s.user_id),
      igProfessionalId: me.user_id ? String(me.user_id) : undefined,
      username: me.username,
      token,
      tokenIssued: Date.now(),
      tokenExpires: Date.now() + (long.expires_in || 5184000) * 1000,
      connectedAt: Date.now(),
    },
  }];
}

// ---------- TikTok ----------
const TT_ERRORS = {
  access_token_invalid: 'O acesso ao TikTok expirou ou foi revogado. Reconecte o perfil.',
  scope_not_authorized: 'O TikTok não autorizou a publicação (permissão video.publish). Reconecte e aceite todas as permissões; confira se o app tem o produto Content Posting API com Direct Post ativado.',
  scope_permission_missed: 'Falta a permissão video.publish. Reconecte o perfil e aceite todas as permissões.',
  spam_risk_too_many_posts: 'Limite diário de posts desta conta do TikTok atingido. Tente amanhã.',
  spam_risk_user_banned_from_posting: 'Esta conta do TikTok está impedida de publicar no momento.',
  reached_active_user_cap: 'O app do TikTok atingiu o limite diário de criadores ativos. Tente mais tarde.',
  unaudited_client_can_only_post_to_private_accounts:
    'Seu app do TikTok ainda não passou na auditoria: só dá para publicar se a conta do TikTok estiver PRIVADA (Configurações e privacidade → Privacidade → Conta privada). O vídeo sai como "Só eu".',
  url_ownership_unverified: 'Domínio não verificado no TikTok.',
  privacy_level_option_mismatch: 'O nível de privacidade escolhido não é permitido para esta conta do TikTok.',
  rate_limit_exceeded: 'Muitas requisições ao TikTok. Aguarde um minuto e tente de novo.',
  invalid_grant: 'O login do TikTok expirou. Reconecte o perfil.',
  invalid_client: 'Client key / Client secret do TikTok inválidos. Confira em Configurações.',
};
function ttError(j, status) {
  const code = j?.error?.code || j?.error || '';
  const raw = j?.error?.message || j?.error_description || `HTTP ${status}`;
  const e = new Error(`TikTok: ${TT_ERRORS[code] || raw}`);
  e.status = status;
  e.code = code;
  return e;
}
async function ttPost(path, token, body) {
  const r = await fetch(`${TT_API}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.error && j.error.code && j.error.code !== 'ok')) throw ttError(j, r.status);
  return j.data || {};
}
async function ttToken(body) {
  const c = cfg();
  const r = await fetch(`${TT_API}/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body: form({ client_key: c.tiktokClientKey, client_secret: c.tiktokClientSecret, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || !j.access_token) throw ttError(j, r.status);
  return j;
}
const ttAuthFromToken = (t, prev = {}) => ({
  ...prev,
  via: 'tiktok_login',
  openId: t.open_id || prev.openId,
  scope: t.scope || prev.scope,
  accessToken: t.access_token,
  accessExpires: Date.now() + ((t.expires_in || 7200) - 120) * 1000,
  refreshToken: t.refresh_token || prev.refreshToken,
  refreshExpires: t.refresh_expires_in ? Date.now() + t.refresh_expires_in * 1000 : prev.refreshExpires,
});

async function tiktokCallback(code, redirectUri, verifier) {
  const tok = await ttToken({ code, grant_type: 'authorization_code', redirect_uri: redirectUri, code_verifier: verifier });
  const scopes = String(tok.scope || '');
  if (scopes && !scopes.includes('video.publish'))
    throw new Error('O TikTok não concedeu a permissão de publicar (video.publish). Reconecte e aceite todas as permissões.');
  const auth = ttAuthFromToken(tok);
  let name = '', handle = '', avatar = null;
  try {
    const r = await fetch(`${TT_API}/user/info/?fields=open_id,avatar_url,display_name`, { headers: { Authorization: `Bearer ${auth.accessToken}` } });
    const j = await r.json();
    name = j.data?.user?.display_name || '';
    avatar = j.data?.user?.avatar_url || null;
  } catch {}
  try {
    const ci = await ttPost('/post/publish/creator_info/query/', auth.accessToken);
    name = name || ci.creator_nickname;
    if (ci.creator_username) { handle = `@${ci.creator_username}`; auth.username = ci.creator_username; }
    avatar = avatar || ci.creator_avatar_url || null;
  } catch {}
  return [{ platform: 'tiktok', name: name || handle || 'TikTok', handle: handle || name || auth.openId, avatar, auth }];
}

// ---------- renovação de tokens ----------
export async function ensureFresh(profile) {
  const a = profile?.auth;
  if (!a) throw new Error(`O perfil "${profile?.name || ''}" não está conectado. Clique em Conectar.`);
  const now = Date.now();
  if (profile.platform === 'tiktok') {
    if (a.accessToken && a.accessExpires > now + 5 * 60 * 1000) return a;
    if (!a.refreshToken || (a.refreshExpires && a.refreshExpires < now))
      throw new Error(`O login do TikTok de "${profile.name}" expirou. Reconecte o perfil.`);
    const tok = await ttToken({ grant_type: 'refresh_token', refresh_token: a.refreshToken });
    return ttAuthFromToken(tok, a); // o refresh_token muda a cada renovação: salve o novo
  }
  if (a.via === 'instagram_login') {
    if (a.tokenExpires && a.tokenExpires < now)
      throw new Error(`O login do Instagram de "${profile.name}" expirou (60 dias sem uso). Reconecte o perfil.`);
    const age = now - (a.tokenIssued || 0);
    const left = (a.tokenExpires || 0) - now;
    if (age > 24 * 3600 * 1000 && left < 50 * 86400 * 1000) {
      const j = await jfetch(`https://graph.instagram.com/refresh_access_token?${form({ grant_type: 'ig_refresh_token', access_token: a.token })}`, {}, 'Instagram');
      return { ...a, token: j.access_token, tokenIssued: now, tokenExpires: now + (j.expires_in || 5184000) * 1000 };
    }
    return a;
  }
  // Facebook Login: o token de Página obtido de um token de usuário de longa duração não expira.
  if (!a.pageToken) throw new Error(`Reconecte o perfil "${profile.name}".`);
  return a;
}

// ---------- publicação ----------
// publish(profile, { file, caption, title, coverFile, privacy, onProgress, aiGenerated })
//   privacy (TikTok): 'public' | 'followers' | 'friends' | 'private'
//   onProgress(pct 0-100, mensagem)
// → { id, url, note?, auth? }  (auth vem preenchido quando os tokens foram renovados: salve no perfil)
export async function publish(profile, opts = {}) {
  const before = profile.auth;
  const auth = await ensureFresh(profile);
  const p = { ...profile, auth };
  let res;
  if (profile.platform === 'facebook') res = await publishFacebook(p, opts);
  else if (profile.platform === 'instagram') res = await publishInstagram(p, opts);
  else if (profile.platform === 'tiktok') res = await publishTikTok(p, opts);
  else throw new Error(`Plataforma desconhecida: ${profile.platform}`);
  if (auth !== before) res.auth = auth;
  return res;
}

async function ruploadPost(uri, token, buf, ctx) {
  const r = await fetch(uri, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(buf.length), 'Content-Type': 'application/octet-stream' },
    body: buf,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false || j.error) {
    if (j.error) throw metaError(j, r.status, ctx);
    throw new Error(`${ctx}: falha no envio do arquivo (${j.debug_info?.message || `HTTP ${r.status}`}).`);
  }
}

async function publishFacebook(profile, { file, caption, title, coverFile, onProgress, aiGenerated = true }) {
  const { pageId, pageToken } = profile.auth;
  checkFile(file, { min: 3, max: 90, label: 'Reels do Facebook' });
  const tk = encodeURIComponent(pageToken);
  progress(onProgress, 2, 'Iniciando envio ao Facebook…');
  const start = await jfetch(`${FB_GRAPH}/${pageId}/video_reels`, { method: 'POST', body: form({ upload_phase: 'start', access_token: pageToken }) }, 'Facebook');
  const videoId = start.video_id;
  const uploadUrl = start.upload_url || `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}/${videoId}`;
  progress(onProgress, 10, 'Enviando vídeo ao Facebook…');
  await ruploadPost(uploadUrl, pageToken, fs.readFileSync(file), 'Facebook');
  progress(onProgress, 60, 'Publicando o Reel…');
  await jfetch(`${FB_GRAPH}/${pageId}/video_reels`, {
    method: 'POST',
    body: form({
      access_token: pageToken,
      video_id: videoId,
      upload_phase: 'finish',
      video_state: 'PUBLISHED',
      description: (caption || '').slice(0, 5000),
      title: title ? title.slice(0, 255) : undefined,
      is_ai_generated: aiGenerated ? 'true' : undefined,
    }),
  }, 'Facebook');

  let note;
  if (coverFile && fs.existsSync(coverFile)) {
    try {
      const fd = new FormData();
      fd.set('access_token', pageToken);
      fd.set('is_preferred', 'true');
      fd.set('source', new Blob([fs.readFileSync(coverFile)], { type: /\.png$/i.test(coverFile) ? 'image/png' : 'image/jpeg' }), 'capa.jpg');
      const r = await fetch(`${FB_GRAPH}/${videoId}/thumbnails`, { method: 'POST', body: fd });
      if (!r.ok) note = 'Reel publicado, mas a capa personalizada não foi aceita pelo Facebook.';
    } catch { note = 'Reel publicado, mas a capa personalizada não foi aceita pelo Facebook.'; }
  }

  // Acompanha o processamento (até ~10 min).
  for (let i = 0; i < 120; i++) {
    await sleep(5000);
    let st;
    try { st = (await jfetch(`${FB_GRAPH}/${videoId}?fields=status&access_token=${tk}`, {}, 'Facebook')).status || {}; } catch { continue; }
    const vs = st.video_status;
    if (vs === 'error' || vs === 'upload_failed' || vs === 'expired' || st.processing_phase?.status === 'error' || st.publishing_phase?.status === 'error') {
      const det = st.processing_phase?.errors?.[0]?.message || st.publishing_phase?.errors?.[0]?.message || vs;
      throw new Error(`Facebook: o Reel falhou no processamento (${det}). Confira se o vídeo é vertical 9:16 e tem de 3 a 90 s.`);
    }
    if (st.publishing_phase?.status === 'complete' || (vs === 'ready' && st.publishing_phase?.status !== 'in_progress')) break;
    progress(onProgress, 60 + Math.min(35, i), 'Facebook processando o Reel…');
  }
  progress(onProgress, 100, 'Publicado no Facebook.');
  return { id: String(videoId), url: `https://www.facebook.com/reel/${videoId}`, ...(note ? { note } : {}) };
}

async function publishInstagram(profile, { file, caption, coverFile, onProgress, aiGenerated = true }) {
  const a = profile.auth;
  const viaIg = a.via === 'instagram_login';
  const host = viaIg ? IG_GRAPH : FB_GRAPH;
  let token = viaIg ? a.token : a.pageToken;
  checkFile(file, { min: 3, max: 15 * 60, label: 'Reels do Instagram' });
  const ig = a.igUserId;
  progress(onProgress, 2, 'Criando o Reel no Instagram…');
  const params = { media_type: 'REELS', upload_type: 'resumable', caption: (caption || '').slice(0, 2200), share_to_feed: 'true', is_ai_generated: aiGenerated ? 'true' : undefined };
  let cont;
  try {
    cont = await jfetch(`${host}/${ig}/media`, { method: 'POST', body: form({ ...params, access_token: token }) }, 'Instagram');
  } catch (e) {
    // Fallback: alguns casos exigem o token de usuário em vez do token de Página.
    if (viaIg || !a.userToken || !(e.code === 190 || e.code === 10 || (e.code >= 200 && e.code <= 299))) throw e;
    if (a.userExpires && a.userExpires < Date.now()) throw e;
    token = a.userToken;
    cont = await jfetch(`${host}/${ig}/media`, { method: 'POST', body: form({ ...params, access_token: token }) }, 'Instagram');
  }
  const containerId = cont.id;
  const uri = cont.uri || `https://rupload.facebook.com/ig-api-upload/${GRAPH_VERSION}/${containerId}`;
  progress(onProgress, 10, 'Enviando vídeo ao Instagram…');
  await ruploadPost(uri, token, fs.readFileSync(file), 'Instagram');
  progress(onProgress, 55, 'Instagram processando o vídeo…');

  const tk = encodeURIComponent(token);
  let ok = false;
  for (let i = 0; i < 120; i++) {
    await sleep(i < 6 ? 5000 : 10000);
    let st;
    try { st = await jfetch(`${host}/${containerId}?fields=status_code,status&access_token=${tk}`, {}, 'Instagram'); } catch (e) { if (e.code === 190) throw e; continue; }
    if (st.status_code === 'FINISHED' || st.status_code === 'PUBLISHED') { ok = true; break; }
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED')
      throw new Error(`Instagram: o vídeo foi recusado no processamento (${st.status || st.status_code}). Confira formato (mp4 H.264/AAC), proporção 9:16 e duração (3 s a 15 min).`);
    progress(onProgress, 55 + Math.min(35, i), 'Instagram processando o vídeo…');
  }
  if (!ok) throw new Error('Instagram: o processamento do vídeo demorou demais. Tente publicar de novo mais tarde.');

  progress(onProgress, 92, 'Publicando no Instagram…');
  let pub;
  for (let i = 0; i < 5; i++) {
    try {
      pub = await jfetch(`${host}/${ig}/media_publish`, { method: 'POST', body: form({ creation_id: containerId, access_token: token }) }, 'Instagram');
      break;
    } catch (e) {
      if (e.subcode === 2207027 && i < 4) { await sleep(8000); continue; } // mídia ainda não pronta
      throw e;
    }
  }
  let url = `https://www.instagram.com/${a.username || ''}`;
  try {
    const m = await jfetch(`${host}/${pub.id}?fields=permalink&access_token=${tk}`, {}, 'Instagram');
    if (m.permalink) url = m.permalink;
  } catch {}
  progress(onProgress, 100, 'Publicado no Instagram.');
  const note = coverFile ? 'A capa personalizada não é enviada ao Instagram (a API só aceita capa por URL pública); foi usado o primeiro quadro.' : undefined;
  return { id: String(pub.id), url, ...(note ? { note } : {}) };
}

const TT_PRIVACY = { public: 'PUBLIC_TO_EVERYONE', everyone: 'PUBLIC_TO_EVERYONE', followers: 'FOLLOWER_OF_CREATOR', friends: 'MUTUAL_FOLLOW_FRIENDS', private: 'SELF_ONLY', self: 'SELF_ONLY', unlisted: 'SELF_ONLY' };

async function publishTikTok(profile, { file, caption, title, privacy = 'public', onProgress, aiGenerated = true }) {
  const a = profile.auth;
  const token = a.accessToken;
  progress(onProgress, 2, 'Consultando a conta do TikTok…');
  const ci = await ttPost('/post/publish/creator_info/query/', token);
  const { size } = checkFile(file, { min: 3, max: ci.max_video_post_duration_sec || 600, label: 'o TikTok' });
  if (size > 4 * 1024 ** 3) throw new Error('Arquivo grande demais para o TikTok (máximo 4 GB).');

  const options = ci.privacy_level_options || [];
  const wanted = TT_PRIVACY[String(privacy).toLowerCase()] || (options.includes(privacy) ? privacy : 'PUBLIC_TO_EVERYONE');
  let level = wanted;
  let note;
  if (!truthy(cfg().tiktokAudited)) {
    level = 'SELF_ONLY';
    if (wanted !== 'SELF_ONLY')
      note = 'Publicado como "Só eu" (privado): o app do TikTok ainda não passou na auditoria (enquanto isso a conta precisa estar privada). Para deixar público: torne a conta pública no TikTok e mude a privacidade do vídeo para "Todos".';
  } else if (!options.includes(wanted)) {
    level = options.includes('SELF_ONLY') ? 'SELF_ONLY' : options[0];
    note = `A conta do TikTok não permite "${wanted}" (conta privada?). Publicado como "${level === 'SELF_ONLY' ? 'Só eu' : level}".`;
  }

  const text = [title, caption].filter(Boolean).join('\n\n') || '';
  const CH = 10 * 1024 * 1024;
  const single = size <= CH;
  const chunkSize = single ? size : CH;
  const count = single ? 1 : Math.floor(size / CH);

  progress(onProgress, 5, 'Iniciando envio ao TikTok…');
  const init = await ttPost('/post/publish/video/init/', token, {
    post_info: {
      title: text.slice(0, 2200),
      privacy_level: level,
      disable_comment: !!ci.comment_disabled,
      disable_duet: !!ci.duet_disabled,
      disable_stitch: !!ci.stitch_disabled,
      is_aigc: !!aiGenerated,
    },
    source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunkSize, total_chunk_count: count },
  });
  const { publish_id: publishId, upload_url: uploadUrl } = init;

  const fd = fs.openSync(file, 'r');
  try {
    for (let i = 0; i < count; i++) {
      const startB = i * chunkSize;
      const endB = i === count - 1 ? size - 1 : startB + chunkSize - 1;
      const buf = Buffer.alloc(endB - startB + 1);
      fs.readSync(fd, buf, 0, buf.length, startB);
      let r;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          r = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(buf.length), 'Content-Range': `bytes ${startB}-${endB}/${size}` },
            body: buf,
          });
          if (r.ok || r.status < 500) break;
        } catch (e) { if (attempt === 2) throw new Error(`TikTok: falha de rede no envio (${e.message}).`); }
        await sleep(2000 * (attempt + 1));
      }
      if (!r || !(r.ok || r.status === 206 || r.status === 201))
        throw new Error(`TikTok: falha no envio do trecho ${i + 1}/${count} (HTTP ${r?.status}).`);
      progress(onProgress, 5 + ((i + 1) / count) * 60, `Enviando ao TikTok… (${i + 1}/${count})`);
    }
  } finally {
    fs.closeSync(fd);
  }

  progress(onProgress, 70, 'TikTok processando o vídeo…');
  let postId = null;
  for (let i = 0; i < 90; i++) {
    await sleep(i < 10 ? 3000 : 8000);
    let st;
    try { st = await ttPost('/post/publish/status/fetch/', token, { publish_id: publishId }); } catch (e) { if (e.status === 401) throw e; continue; }
    if (st.status === 'FAILED') throw new Error(`TikTok: a publicação falhou (${ttFailReason(st.fail_reason)}).`);
    if (st.status === 'PUBLISH_COMPLETE') {
      postId = (st.publicaly_available_post_id || st.publicly_available_post_id || [])[0] || null;
      break;
    }
    progress(onProgress, 70 + Math.min(25, i), 'TikTok processando o vídeo…');
  }
  const user = a.username || ci.creator_username;
  const url = postId && user ? `https://www.tiktok.com/@${user}/video/${postId}` : user ? `https://www.tiktok.com/@${user}` : 'https://www.tiktok.com/';
  progress(onProgress, 100, 'Enviado ao TikTok.');
  if (!postId && level === 'SELF_ONLY') note = (note ? note + ' ' : '') + 'Vídeos "Só eu" não têm link público; veja no seu perfil do TikTok.';
  return { id: String(postId || publishId), url, privacy: level, ...(note ? { note } : {}) };
}

function ttFailReason(r) {
  const map = {
    file_format_check_failed: 'formato de arquivo não aceito',
    duration_check_failed: 'duração do vídeo fora do limite da conta',
    frame_rate_check_failed: 'taxa de quadros não aceita',
    picture_size_check_failed: 'resolução não aceita',
    video_pull_failed: 'falha ao baixar o vídeo',
    publish_cancelled: 'publicação cancelada',
    auth_removed: 'o acesso do app foi removido — reconecte o perfil',
    spam_risk_too_many_posts: 'limite diário de posts atingido',
    spam_risk_user_banned_from_posting: 'conta impedida de publicar',
    internal: 'erro interno do TikTok, tente de novo',
  };
  return map[r] || r || 'motivo desconhecido';
}
