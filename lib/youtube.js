// YouTube: números dos links de referência, login OAuth dos canais, upload e métricas.
import fs from 'node:fs';
import * as store from './store.js';

const API = 'https://www.googleapis.com/youtube/v3';
const SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
];

async function gget(url, token) {
  const r = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j.error?.message || r.statusText;
    const reason = j.error?.errors?.[0]?.reason;
    const e = new Error(reason === 'quotaExceeded' ? 'Cota diária da API do YouTube esgotada. Ela renova à meia-noite (horário do Pacífico).' : `YouTube API: ${msg}`);
    e.status = r.status;
    e.reason = reason;
    throw e;
  }
  return j;
}

// ISO 8601 (PT1H2M3S) → segundos
export function isoDur(s) {
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || '');
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

// Extrai IDs de vídeo de um texto com links (watch?v=, youtu.be/, shorts/, embed/, live/) ou IDs soltos.
export function extractVideoIds(text) {
  const ids = [];
  const add = (id) => { if (id && !ids.includes(id)) ids.push(id); };
  const re = /(?:youtube\.com\/(?:watch\?(?:[^\s]*?&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/g;
  for (const m of String(text || '').matchAll(re)) add(m[1]);
  for (const tok of String(text || '').split(/[\s,;]+/)) if (/^[\w-]{11}$/.test(tok) && /[0-9A-Z_-]/.test(tok)) add(tok);
  return ids;
}

// Dados completos (views, outlier, canal) de vídeos escolhidos por você. Sem chave da API, usa o oEmbed público (só título, canal e capa).
export async function videosByIds(ids) {
  if (!ids.length) return [];
  const key = store.config().youtubeApiKey;
  if (key) {
    try { return await videosByIdsApi(ids, key); } catch (e) { console.warn('[meus links] API falhou, usando oEmbed:', e.message); }
  }
  const out = [];
  for (const id of ids) {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`);
      if (!r.ok) continue;
      const j = await r.json();
      out.push({ videoId: id, url: `https://www.youtube.com/watch?v=${id}`, title: j.title, description: '', thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, channelId: '', channelTitle: j.author_name, channelUrl: j.author_url, publishedAt: null, durationSec: 0, views: null, subs: null, outlier: null, viewsPerDay: null, partial: true });
    } catch {}
  }
  return out;
}
async function videosByIdsApi(ids, key) {
  const videos = [];
  for (const part of chunk(ids, 50)) {
    const j = await gget(`${API}/videos?part=snippet,statistics,contentDetails&id=${part.join(',')}&key=${key}`);
    videos.push(...(j.items || []));
  }
  const channels = {};
  for (const part of chunk([...new Set(videos.map((v) => v.snippet.channelId))], 50)) {
    const j = await gget(`${API}/channels?part=snippet,statistics&id=${part.join(',')}&key=${key}`);
    for (const c of j.items || []) channels[c.id] = c;
  }
  const scored = scoreVideos(videos, channels, { kind: 'any' });
  return ids.map((id) => scored.find((v) => v.videoId === id)).filter(Boolean);
}

// Cálculo puro do "outlier": views do vídeo ÷ média de views por vídeo do canal.
export function scoreVideos(videos, channels, { kind = 'any', minViews = 0, count = 0, now = Date.now() } = {}) {
  const results = [];
  for (const v of videos) {
    const secs = isoDur(v.contentDetails?.duration);
    if (kind === 'long' && secs <= 180) continue;
    if (kind === 'short' && secs > 180) continue;
    const views = +v.statistics?.viewCount || 0;
    if (views < minViews) continue;
    const ch = channels[v.snippet.channelId];
    const chViews = +ch?.statistics?.viewCount || 0;
    const chVideos = Math.max(1, +ch?.statistics?.videoCount || 1);
    const subs = ch?.statistics?.hiddenSubscriberCount ? null : +ch?.statistics?.subscriberCount || 0;
    const avg = chViews / chVideos;
    const ageDays = Math.max(1, (now - new Date(v.snippet.publishedAt).getTime()) / 86400000);
    results.push({
      videoId: v.id,
      url: `https://www.youtube.com/watch?v=${v.id}`,
      title: v.snippet.title,
      description: (v.snippet.description || '').slice(0, 500),
      thumbnail: v.snippet.thumbnails?.high?.url || v.snippet.thumbnails?.medium?.url,
      channelId: v.snippet.channelId,
      channelTitle: v.snippet.channelTitle,
      publishedAt: v.snippet.publishedAt,
      durationSec: secs,
      views,
      likes: +v.statistics?.likeCount || 0,
      comments: +v.statistics?.commentCount || 0,
      subs,
      channelAvgViews: Math.round(avg),
      outlier: avg > 0 ? views / avg : 0,
      viewsPerSub: subs ? views / subs : null,
      viewsPerDay: Math.round(views / ageDays),
      ageDays: Math.round(ageDays),
    });
  }
  results.sort((a, b) => b.outlier - a.outlier);
  return count > 0 ? results.slice(0, count) : results;
}

// ---------- OAuth (cada canal faz login numa janela do navegador) ----------
export function authUrl(redirectUri, state) {
  const { googleClientId } = store.config();
  if (!googleClientId) throw new Error('Configure o Client ID do Google (OAuth) em Configurações.');
  const p = new URLSearchParams({
    client_id: googleClientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function tokenRequest(body) {
  const { googleClientId, googleClientSecret } = store.config();
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: googleClientId, client_secret: googleClientSecret, ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google OAuth: ${j.error_description || j.error}`);
  return j;
}

export async function finishAuth(code, redirectUri) {
  const tok = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri });
  const j = await gget(`${API}/channels?part=snippet,statistics&mine=true`, tok.access_token);
  const ch = j.items?.[0];
  if (!ch) throw new Error('Esta conta Google não tem canal do YouTube.');
  const existing = store.list('channels').find((c) => c.channelId === ch.id);
  const data = {
    channelId: ch.id,
    title: ch.snippet.title,
    thumbnail: ch.snippet.thumbnails?.default?.url,
    refreshToken: tok.refresh_token || existing?.refreshToken,
    accessToken: tok.access_token,
    accessExpires: Date.now() + (tok.expires_in - 60) * 1000,
  };
  return existing ? store.update('channels', existing.id, data) : store.insert('channels', data);
}

async function accessToken(channel) {
  if (channel.accessToken && channel.accessExpires > Date.now()) return channel.accessToken;
  if (!channel.refreshToken) throw new Error(`Reconecte o canal "${channel.title}".`);
  const tok = await tokenRequest({ refresh_token: channel.refreshToken, grant_type: 'refresh_token' });
  store.update('channels', channel.id, { accessToken: tok.access_token, accessExpires: Date.now() + (tok.expires_in - 60) * 1000 });
  return tok.access_token;
}

// Upload resumível + thumbnail.
export async function uploadVideo(channel, { file, thumbnail, title, description, tags, privacy = 'private', publishAt, language, categoryId = '22', madeForKids = false }) {
  const token = await accessToken(channel);
  const size = fs.statSync(file).size;
  const status = { privacyStatus: publishAt ? 'private' : privacy, selfDeclaredMadeForKids: madeForKids, containsSyntheticMedia: true };
  if (publishAt) status.publishAt = new Date(publishAt).toISOString();
  const meta = {
    snippet: {
      title: title.slice(0, 100),
      description: description.slice(0, 5000),
      tags: (tags || []).slice(0, 30),
      categoryId,
      ...(language ? { defaultLanguage: language, defaultAudioLanguage: language } : {}),
    },
    status,
  };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(size),
      'X-Upload-Content-Type': 'video/mp4',
    },
    body: JSON.stringify(meta),
  });
  if (!init.ok) throw new Error(`Upload (início): ${init.status} ${await init.text()}`);
  const location = init.headers.get('location');
  const put = await fetch(location, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4', 'Content-Length': String(size) },
    body: fs.readFileSync(file),
  });
  const video = await put.json().catch(() => ({}));
  if (!put.ok) throw new Error(`Upload: ${put.status} ${video.error?.message || ''}`);

  let thumbWarning = null;
  if (thumbnail && fs.existsSync(thumbnail)) {
    const t = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${video.id}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' },
      body: fs.readFileSync(thumbnail),
    });
    if (!t.ok) thumbWarning = 'Vídeo enviado, mas a thumbnail não foi aceita (o canal precisa estar verificado por telefone para thumbnails personalizadas).';
  }
  return { videoId: video.id, url: `https://youtu.be/${video.id}`, thumbWarning };
}

// Métricas do canal: estatísticas públicas + YouTube Analytics diário dos
// últimos 2 anos (permite qualquer período ≤ 1 ano e a comparação com o
// período anterior). Receita estimada já convertida para reais (currency=BRL).
export async function channelStats(channel, days = 730) {
  const token = await accessToken(channel);
  const j = await gget(`${API}/channels?part=statistics,snippet&id=${channel.channelId}`, token);
  const it = j.items?.[0] || {};
  const st = it.statistics || {};
  const end = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const base = `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${start}&endDate=${end}&dimensions=day&sort=day&currency=BRL`;
  let rows = [];
  let hasRevenue = false;
  let analyticsError = null;
  try {
    const r = await gget(`${base}&metrics=views,estimatedMinutesWatched,subscribersGained,subscribersLost,estimatedRevenue`, token);
    rows = (r.rows || []).map(([day, views, minutes, gained, lost, revenue]) => ({ day, views, minutes, subs: gained - lost, revenue }));
    hasRevenue = true;
  } catch {
    try {
      const r = await gget(`${base}&metrics=views,estimatedMinutesWatched,subscribersGained,subscribersLost`, token);
      rows = (r.rows || []).map(([day, views, minutes, gained, lost]) => ({ day, views, minutes, subs: gained - lost, revenue: null }));
    } catch (err) {
      analyticsError = err.message;
    }
  }
  return {
    subscribers: +st.subscriberCount || 0,
    totalViews: +st.viewCount || 0,
    videoCount: +st.videoCount || 0,
    customUrl: it.snippet?.customUrl || null,
    daily: rows,
    hasRevenue,
    analyticsError,
    fetchedAt: new Date().toISOString(),
  };
}
