// Faísca Studio — servidor local. Abra http://127.0.0.1:4777 no navegador.
import * as stock from './lib/stock.js';
import * as auth from './lib/auth.js';
import * as clone from './lib/clone.js';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { exec, spawn } from 'node:child_process';
import * as store from './lib/store.js';
import * as yt from './lib/youtube.js';
import * as ai from './lib/ai.js';
import * as tts from './lib/tts.js';
import * as jobs from './lib/jobs.js';
import * as kiwify from './lib/kiwify.js';
import * as claudeCode from './lib/claudecode.js';
import * as eta from './lib/eta.js';
import * as opcoes from './lib/opcoes.js';
import * as animate from './lib/animate.js';
import { PLATFORMS, PROFILE_PLATFORMS, cleanPlatforms, maxMinutes } from './lib/platforms.js';
import { allStyles, sanitizeStyle, getStyle } from './lib/styles.js';
import { ffmpeg, duration, hasFfmpeg } from './lib/ff.js';
import { importThumbnail, renderStylePreview } from './lib/render.js';
import * as storyRoutes from './lib/routes-story.js';
import * as socialRoutes from './lib/routes-social.js';

const PKG = JSON.parse(fs.readFileSync(path.join(store.ROOT, 'package.json'), 'utf8'));
const PORT = Number(process.env.PORT) || 4777;
const HOST = process.env.FAISCA_HOST || '127.0.0.1';
const IS_WIN = process.platform === 'win32';
const REDIRECT = `http://127.0.0.1:${PORT}/oauth/callback`;
const app = express();
app.use(express.json({ limit: '40mb' })); // 40 MB: áudio de voz para clonar vem em base64
// Acesso pela internet (VPS, pelo Caddy) pede senha; direto em 127.0.0.1 não.
auth.routes(app, path.join(store.ROOT, 'public'));
app.use(auth.middleware);
app.use(express.static(path.join(store.ROOT, 'public')));
app.use('/media', express.static(store.PROJECTS_DIR));
app.use('/files', express.static(store.UPLOADS_DIR));
app.use('/fonts', express.static(path.join(store.ROOT, 'node_modules', 'geist', 'dist', 'fonts')));
app.use('/docs', express.static(path.join(store.ROOT, 'docs'), { setHeaders: (res, p) => { if (p.endsWith('.md')) res.setHeader('Content-Type', 'text/plain; charset=utf-8'); } }));
app.use('/supervisor', express.static(path.join(store.ROOT, 'supervisor', 'report')));

const SECRET_KEYS = ['anthropicKey', 'youtubeApiKey', 'googleClientSecret', 'pexelsKey', 'pixabayKey', 'elevenlabsKey', 'openaiKey', 'voicestudioKey', 'kiwifyClientSecret', 'metaAppSecret', 'tiktokClientSecret', 'instagramAppSecret'];
const mask = (v) => (v ? '••••' + v.slice(-4) : '');
const hasAI = async () => !!(await ai.provider());

// ---------- Configurações ----------
app.get('/api/config', (req, res) => {
  const out = {};
  for (const [k, v] of Object.entries(store.config())) out[k] = SECRET_KEYS.includes(k) ? mask(v) : v;
  res.json(out);
});
// Vozes clonadas (Chatterbox): trecho de 8 a 20 s de alguém falando.
app.get('/api/clones', (req, res) => res.json({ available: clone.available(), voices: clone.list() }));
app.post('/api/clones', async (req, res) => {
  try {
    res.json(await clone.add({ name: req.body?.name, audioBase64: req.body?.audio, lang: req.body?.lang || 'pt' }));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.delete('/api/clones/:id', (req, res) => { clone.remove(req.params.id); res.json({ ok: true }); });
app.get('/api/clones/:id/audio', (req, res) => {
  const f = path.join(clone.VOZES_DIR, path.basename(req.params.id) + '.wav');
  fs.existsSync(f) ? res.sendFile(f) : res.status(404).end();
});
// Teste de uma voz na aba Vozes: roda em segundo plano (a clonada leva minutos) e devolve o endereço do áudio.
app.post('/api/voices/speak', (req, res) => {
  const voice = String(req.body?.voice || '');
  const text = String(req.body?.text || '').trim().slice(0, 600);
  if (!voice || !text) return res.status(400).json({ error: 'Escreva o texto para ouvir.' });
  const dir = path.join(store.UPLOADS_DIR, 'voicetest');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^fala_/.test(f) && Date.now() - fs.statSync(path.join(dir, f)).mtimeMs > 864e5) fs.rmSync(path.join(dir, f), { force: true });
  const base = path.join(dir, `fala_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
  res.json(storyRoutes.startTask('voz', 'Gerando a fala de teste', async (step) => {
    step(voice.startsWith('clone:') ? 'A voz clonada é lenta: pode levar alguns minutos…' : 'Gerando…');
    try {
      await tts.synth(voice, text, base + '.wav', Number(req.body?.rate) || 0);
      await ffmpeg(['-i', base + '.wav', '-c:a', 'aac', '-b:a', '128k', base + '.m4a']);
    } finally { for (const e of ['.wav', '.words.json', '.txt']) fs.rmSync(base + e, { force: true }); }
    return { url: `/files/voicetest/${path.basename(base)}.m4a` };
  }));
});
// Fala um texto avulso numa voz clonada e devolve em m4a (o Ultron usa pelo Signal). Lento: ~20 s por segundo de fala.
app.post('/api/clones/:id/falar', async (req, res) => {
  const id = path.basename(req.params.id);
  const text = String(req.body?.text || '').trim().slice(0, 3000);
  if (!clone.list().some((v) => v.id === id)) return res.status(404).json({ error: 'Essa voz clonada não existe.' });
  if (!text) return res.status(400).json({ error: 'Faltou o texto para falar.' });
  const dir = path.join(store.UPLOADS_DIR, 'voicetest');
  fs.mkdirSync(dir, { recursive: true });
  const base = path.join(dir, `clone_${id}_${Date.now()}`);
  try {
    await tts.synth('clone:' + id, text, base + '.wav', 0);
    await ffmpeg(['-y', '-i', base + '.wav', '-c:a', 'aac', '-b:a', '96k', base + '.m4a']);
    res.sendFile(base + '.m4a', () => { for (const e of ['.wav', '.m4a']) fs.rmSync(base + e, { force: true }); });
  } catch (e) {
    for (const e2 of ['.wav', '.m4a']) fs.rmSync(base + e2, { force: true });
    res.status(500).json({ error: e.message.slice(0, 300) });
  }
});
// Testa a chave do Pixabay (a digitada no campo, ou a salva).
app.post('/api/config/test-pixabay', async (req, res) => {
  const typed = String(req.body?.key || '').trim();
  const key = typed && !typed.startsWith('••••') ? typed : store.config().pixabayKey;
  if (!key) return res.status(400).json({ error: 'Cole a chave do Pixabay primeiro.' });
  try {
    const r = await stock.testPixabay(key);
    r.ok ? res.json(r) : res.status(400).json({ error: r.error });
  } catch (e) {
    res.status(500).json({ error: 'Não consegui falar com o Pixabay: ' + e.message });
  }
});
app.post('/api/config', (req, res) => {
  const patch = {};
  for (const [k, v] of Object.entries(req.body || {})) {
    if (typeof v !== 'string') continue;
    if (SECRET_KEYS.includes(k) && v.startsWith('••••')) continue;
    patch[k] = v;
  }
  store.setConfig(patch);
  res.json({ ok: true });
});

let updateInfo = null;
async function checkUpdate() {
  const url = process.env.FAISCA_UPDATE_URL || PKG.updateUrl;
  if (!url) return;
  try {
    const r = await fetch(url);
    const j = await r.json();
    const newer = (a, b) => {
      const x = String(a).split('.').map(Number);
      const y = String(b).split('.').map(Number);
      for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
      return false;
    };
    updateInfo = j.version && newer(j.version, PKG.version) ? { version: j.version, notes: j.notes || '', url: j.url || '' } : null;
  } catch {}
}

app.get('/api/status', async (req, res) => {
  const c = store.config();
  res.json({
    version: PKG.version,
    update: updateInfo,
    ffmpeg: await hasFfmpeg(),
    anthropic: await hasAI(),
    aiVia: await ai.provider(),
    claudeCode: await claudeCode.status(req.query.fresh === '1'),
    youtube: !!c.youtubeApiKey,
    oauth: !!(c.googleClientId && c.googleClientSecret),
    pexels: !!c.pexelsKey,
    pixabay: !!c.pixabayKey,
    clone: clone.available(),
    kiwify: kiwify.configured(),
    channels: store.list('channels').length,
    redirectUri: REDIRECT,
    quota: jobs.quota(),
  });
});

// Ideias saiu do app (dez/2026). Os vídeos de referência agora ficam em cada canal,
// na aba Formatos: rotas em lib/routes-story.js.

// ---------- Formatos ----------
// Guardados na coleção "moldes" (nome antigo). Cada formato é um estilo de
// edição + voz + mundo (personagens, contexto) + onde postar.
const STR = (v, n) => String(v ?? '').slice(0, n);
const ids = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map(String).filter(Boolean);
function pickFormato(b, prev = {}) {
  const m = {};
  const has = (k) => k in b;
  if (has('name')) m.name = STR(b.name, 60).trim();
  for (const [k, n] of [['niche', 200], ['audience', 200], ['tone', 200], ['cta', 300], ['extra', 2000], ['channelName', 80], ['baseContext', 4000], ['language', 60], ['languageCode', 10], ['styleId', 60], ['icon', 8], ['voice', 200], ['postTimes', 100], ['categoryId', 4], ['productName', 120], ['kiwifyProductId', 80]]) if (has(k)) m[k] = STR(b[k], n);
  if (has('privacy')) m.privacy = ['public', 'unlisted', 'private'].includes(b.privacy) ? b.privacy : 'public';
  if (has('voiceRate')) m.voiceRate = Math.max(-5, Math.min(5, Number(b.voiceRate) || 0));
  if (has('autoUpload')) m.autoUpload = b.autoUpload === true || b.autoUpload === 'on' || b.autoUpload === 'true';
  if (has('characters')) m.characters = (Array.isArray(b.characters) ? b.characters : []).map((c) => ({ name: STR(c?.name, 60).trim(), about: STR(c?.about, 600).trim() })).filter((c) => c.name).slice(0, 12);
  // Personagens principais e cenários salvos (abas Personagens/Cenários) usados por este formato.
  if (has('castIds')) m.castIds = ids(b.castIds).filter((id) => store.get('characters', id)).slice(0, 8);
  if (has('cenarioIds')) m.cenarioIds = ids(b.cenarioIds).filter((id) => store.get('cenarios', id)).slice(0, 12);
  for (const [k, n] of [['scriptGuide', 4000], ['animationGuide', 4000]]) if (has(k)) m[k] = STR(b[k], n);
  if (has('media')) m.media = ['photo', 'mix', 'video'].includes(b.media) ? b.media : null; // fundo: fotos, vídeos e fotos, ou vídeos
  if (has('translate')) m.translate = b.translate !== false && b.translate !== 'false';
  const kind = has('kind') ? (b.kind === 'vertical' ? 'vertical' : 'long') : prev.kind || 'long';
  m.kind = kind;
  m.format = kind === 'vertical' ? '9:16' : '16:9';
  m.platforms = cleanPlatforms(has('platforms') ? b.platforms : prev.platforms, kind);
  if (has('channelIds')) m.channelIds = ids(b.channelIds).filter((id) => store.get('channels', id));
  if (has('profileIds')) m.profileIds = ids(b.profileIds).filter((id) => store.get('profiles', id));
  const dur = has('durationMin') ? Number(b.durationMin) : Number(prev.durationMin) || (kind === 'vertical' ? 1 : 8);
  m.durationMin = Math.round(Math.max(0.25, Math.min(maxMinutes(m.platforms), dur || 1)) * 4) / 4;
  return m;
}
const FORMATO_DEFAULT = { icon: '🎬', styleId: 'base', castIds: [], cenarioIds: [], translate: true, kind: 'long', format: '16:9', platforms: ['youtube'], durationMin: 8, language: 'português do Brasil', languageCode: 'pt-BR', voice: 'edge:pt-BR-AntonioNeural', voiceRate: 0, characters: [], channelIds: [], profileIds: [], postTimes: '12:00', privacy: 'public', autoUpload: false, cover: null };
app.get('/api/platforms', (req, res) => res.json(PLATFORMS));
storyRoutes.register(app, { pickFormato, FORMATO_DEFAULT });
app.get('/api/moldes', (req, res) => res.json(store.list('moldes')));
app.post('/api/moldes', (req, res) => {
  const m = pickFormato(req.body || {});
  if (!m.name) return res.status(400).json({ error: 'Dê um nome ao formato.' });
  res.json(store.insert('moldes', { ...FORMATO_DEFAULT, ...m }));
});
app.put('/api/moldes/:id', (req, res) => {
  const prev = store.get('moldes', req.params.id);
  if (!prev) return res.status(404).json({ error: 'Formato não encontrado.' });
  const m = pickFormato(req.body || {}, prev);
  if ('name' in m && !m.name) return res.status(400).json({ error: 'Dê um nome ao formato.' });
  res.json(store.update('moldes', req.params.id, m));
});
app.delete('/api/moldes/:id', (req, res) => {
  fs.rmSync(path.join(store.UPLOADS_DIR, 'covers', req.params.id + '.jpg'), { force: true });
  res.json({ ok: store.remove('moldes', req.params.id) });
});
// Capa do formato: uma imagem leve (640×360) que aparece na aba Formatos.
app.post('/api/moldes/:id/cover', express.raw({ type: () => true, limit: '30mb' }), async (req, res) => {
  const m = store.get('moldes', req.params.id);
  if (!m) return res.status(404).json({ error: 'Formato não encontrado.' });
  if (!req.body?.length) return res.status(400).json({ error: 'Envie uma imagem.' });
  const dir = path.join(store.UPLOADS_DIR, 'covers');
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `${m.id}_in${String(req.query.name || '').match(/\.[a-z0-9]+$/i)?.[0] || '.img'}`);
  fs.writeFileSync(tmp, req.body);
  try {
    await ffmpeg(['-i', tmp, '-frames:v', '1', '-vf', 'scale=640:360:force_original_aspect_ratio=increase,crop=640:360', '-q:v', '4', path.join(dir, m.id + '.jpg')]);
  } catch {
    throw Object.assign(new Error('Não consegui ler essa imagem.'), { status: 400 });
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  res.json(store.update('moldes', m.id, { cover: `/files/covers/${m.id}.jpg?v=${Date.now()}` }));
});
// Um quadro parado da prévia do formato, para a capa do card.
app.get('/api/moldes/:id/still.jpg', async (req, res) => {
  const m = store.get('moldes', req.params.id);
  const src = m && path.join(store.UPLOADS_DIR, 'fmtpreview', m.id + '.mp4');
  if (!m?.preview || !fs.existsSync(src)) return res.status(404).end();
  const out = path.join(store.UPLOADS_DIR, 'fmtpreview', m.id + '.jpg');
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) await ffmpeg(['-ss', '2', '-i', src, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', out]);
  res.set('Cache-Control', 'max-age=3600').sendFile(out);
});
app.delete('/api/moldes/:id/cover', (req, res) => {
  fs.rmSync(path.join(store.UPLOADS_DIR, 'covers', req.params.id + '.jpg'), { force: true });
  const m = store.update('moldes', req.params.id, { cover: null });
  m ? res.json(m) : res.status(404).json({ error: 'Formato não encontrado.' });
});

// ---------- Perfis (Instagram, Facebook, TikTok) ----------
socialRoutes.register(app, { port: PORT, jobsSet: (p, msg) => { p.log = [...(p.log || []), `${new Date().toLocaleTimeString('pt-BR')} — ${msg}`].slice(-80); store.save(); } });
app.get('/api/profiles', (req, res) => res.json(store.list('profiles').map(socialRoutes.publicProfile)));
app.post('/api/profiles', (req, res) => {
  const b = req.body || {};
  if (!PROFILE_PLATFORMS.includes(b.platform)) return res.status(400).json({ error: 'Escolha Instagram, Facebook ou TikTok.' });
  const name = STR(b.name, 60).trim();
  const handle = STR(b.handle, 60).trim().replace(/^@?/, '@');
  if (!name && handle === '@') return res.status(400).json({ error: 'Informe o nome ou o @ do perfil.' });
  res.json(socialRoutes.publicProfile(store.insert('profiles', { platform: b.platform, name: name || handle, handle: handle === '@' ? '' : handle })));
});
app.delete('/api/profiles/:id', (req, res) => {
  for (const m of store.list('moldes')) if (m.profileIds?.includes(req.params.id)) m.profileIds = m.profileIds.filter((x) => x !== req.params.id);
  res.json({ ok: store.remove('profiles', req.params.id) });
});

// ---------- Estilos ----------
app.get('/api/styles', (req, res) => res.json(allStyles()));
app.post('/api/styles', (req, res) => res.json(store.insert('customStyles', sanitizeStyle(req.body || {}))));
app.put('/api/styles/:id', (req, res) => {
  const s = store.update('customStyles', req.params.id, sanitizeStyle(req.body || {}));
  s ? res.json(s) : res.status(404).json({ error: 'Só estilos criados por você podem ser editados.' });
});
app.delete('/api/styles/:id', (req, res) => res.json({ ok: store.remove('customStyles', req.params.id) }));

// Extrai quadros de um vídeo/imagem de referência (usado pelo "aprender estilo").
async function extractFrames(buf, name, work) {
  const ext = (String(name || '').match(/\.[a-z0-9]+$/i)?.[0] || '.bin').toLowerCase();
  const src = path.join(work, 'ref' + ext);
  fs.writeFileSync(src, buf);
  const frames = [];
  if (/^\.(jpe?g|png|webp|bmp)$/.test(ext)) {
    await ffmpeg(['-i', src, '-vf', 'scale=1280:-2', '-frames:v', '1', path.join(work, 'f0.jpg')]);
    frames.push(path.join(work, 'f0.jpg'));
  } else {
    const d = await duration(src);
    for (let i = 0; i < 4; i++) {
      const f = path.join(work, `f${i}.jpg`);
      await ffmpeg(['-ss', String((d * (i + 0.5)) / 4), '-i', src, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '4', f]);
      if (fs.existsSync(f)) frames.push(f);
    }
  }
  if (!frames.length) throw new Error('Não consegui extrair quadros desse arquivo.');
  return frames;
}
app.post('/api/styles/learn', express.raw({ type: () => true, limit: '1gb' }), async (req, res) => {
  if (!req.body?.length) return res.status(400).json({ error: 'Envie um arquivo de vídeo ou imagem.' });
  const work = path.join(store.UPLOADS_DIR, crypto.randomBytes(4).toString('hex'));
  fs.mkdirSync(work, { recursive: true });
  try {
    const frames = await extractFrames(req.body, req.query.name, work);
    if (req.query.dry === '1') return res.json({ frames: frames.length }); // usado pelo supervisor
    const learned = await ai.learnStyle(frames.map((f) => fs.readFileSync(f).toString('base64')), req.query.hint);
    res.json(store.insert('customStyles', { ...sanitizeStyle(learned), learnedFrom: req.query.name || 'referência' }));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

// Prévia animada (mp4 de 3 s) de cada estilo, gerada uma vez e guardada.
const PREVIEW_DIR = path.join(store.UPLOADS_DIR, 'previews');
let previewChain = Promise.resolve();
async function silentWav() {
  const f = path.join(PREVIEW_DIR, 'silence.wav');
  if (!fs.existsSync(f)) await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '3', f]);
  return f;
}
app.get('/api/styles/:id/preview.mp4', async (req, res) => {
  const style = getStyle(req.params.id);
  const key = crypto.createHash('md5').update(JSON.stringify({ ...style, updatedAt: undefined, createdAt: undefined }) + 'v3').digest('hex').slice(0, 10);
  const out = path.join(PREVIEW_DIR, `${style.id}-${key}.mp4`);
  if (!fs.existsSync(out)) {
    previewChain = previewChain.then(async () => {
      if (fs.existsSync(out)) return;
      const dir = path.join(PREVIEW_DIR, 'work_' + style.id);
      fs.mkdirSync(dir, { recursive: true });
      if (style.engine === 'animado') await animate.renderPreview({ style, out });
      else fs.renameSync(await renderStylePreview({ dir, style, silentWav: await silentWav() }), out);
      fs.rmSync(dir, { recursive: true, force: true });
    }).catch(() => {});
    fs.mkdirSync(PREVIEW_DIR, { recursive: true });
    await previewChain;
  }
  if (!fs.existsSync(out)) return res.status(500).json({ error: 'Falha ao gerar prévia.' });
  res.set('Cache-Control', 'max-age=86400').sendFile(out);
});

// ---------- Vozes ----------
app.get('/api/voices', async (req, res) => res.json(await tts.listVoices()));
app.post('/api/voices/test', async (req, res) => {
  const { voice, rate, text } = req.body || {};
  const dir = path.join(store.UPLOADS_DIR, 'voicetest');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `t_${Date.now()}.wav`);
  await tts.synth(voice, text || 'Olá! Esta é uma amostra da voz do seu canal.', out, Number(rate) || 0);
  res.sendFile(out, () => fs.rmSync(out, { force: true }));
});

// ---------- Projetos ----------
const BUSY = [...jobs.ACTIVE, 'enviando'];
const publicProject = (p) => {
  const { manualScript, times, phaseAt, ...rest } = p;
  return { ...rest, hasManualScript: !!manualScript };
};
const getP = (req, res) => {
  const p = store.get('projects', req.params.id);
  if (!p) res.status(404).json({ error: 'Vídeo não encontrado.' });
  return p;
};
app.get('/api/projects', (req, res) => {
  const etas = eta.all();
  res.json(store.list('projects').map((p) => ({ ...publicProject(p), eta: etas[p.id] || null })));
});
app.get('/api/projects/:id', (req, res) => {
  const p = getP(req, res);
  if (p) res.json(publicProject(p));
});

// Onde este vídeo vai ser postado (escolhido antes de produzir).
function cleanTargets(t, molde) {
  if (!t || !molde) return null;
  const platforms = (Array.isArray(t.platforms) ? t.platforms : []).filter((p) => molde.platforms?.includes(p));
  const channelId = t.channelId && store.get('channels', t.channelId) ? t.channelId : null;
  const profileIds = ids(t.profileIds).filter((id) => store.get('profiles', id));
  return { platforms: platforms.length ? platforms : molde.platforms || [], channelId, profileIds };
}
// Elenco, cenários, troca de personagens da referência e "traduzir ou não", escolhidos por vídeo.
function storyChoice(b = {}, onlyGiven = false) {
  const out = {};
  if (!onlyGiven || 'castIds' in b) out.castIds = ids(b.castIds).filter((id) => store.get('characters', id)).slice(0, 8);
  if (!onlyGiven || 'cenarioIds' in b) out.cenarioIds = ids(b.cenarioIds).filter((id) => store.get('cenarios', id)).slice(0, 12);
  if (!onlyGiven || 'characterMap' in b) out.characterMap = (Array.isArray(b.characterMap) ? b.characterMap : []).map((m) => ({ from: STR(m?.from, 60), to: STR(m?.to, 60) })).filter((m) => m.from && m.to).slice(0, 10);
  if (!onlyGiven || 'translate' in b) out.translate = b.translate !== false;
  return out;
}
function cleanLang(b) {
  if (!b?.language) return null;
  return { language: STR(b.language, 60), languageCode: STR(b.languageCode, 10) };
}

// Adicionar vídeo(s) à produção. items = [{topic?, brief?, reference?, manualScript?}]
// brief = o prompt escrito antes de produzir (o que acontece neste vídeo).
app.post('/api/projects', (req, res) => {
  const { moldeId = null, items, start = false, resolution = null, makeThumb = true, styleId = null } = req.body || {};
  const molde = moldeId ? store.get('moldes', moldeId) : null;
  if (moldeId && !molde) return res.status(400).json({ error: 'Formato não encontrado.' });
  // o nome provisório é a 1ª linha do prompt, sem os links
  const firstLine = (s) => { const t = String(s || ''); return (t.replace(/https?:\/\/\S+/g, ' ').split(/\r?\n/).map((x) => x.replace(/\s+/g, ' ').trim()).find(Boolean) || t.trim()).slice(0, 90).trim(); };
  const list = (items || []).map((x) => ({ ...x, topic: x.topic?.trim() || firstLine(x.brief) })).filter((x) => x.topic);
  if (!list.length) return res.status(400).json({ error: 'Escreva o prompt ou o tema do vídeo.' });
  const created = list.map((it) =>
    store.insert('projects', {
      topic: it.topic,
      title: it.topic,
      brief: it.brief?.trim() ? STR(it.brief.trim(), 6000) : null,
      reference: it.reference || (opcoes.cleanUrl(it.link) ? { url: opcoes.cleanUrl(it.link) } : null),
      manualScript: it.manualScript?.trim() || null,
      moldeId,
      ...storyChoice(req.body),
      lang: cleanLang(req.body),
      targets: cleanTargets(req.body?.targets, molde),
      resolution,
      makeThumb,
      styleId,
      status: 'rascunho',
      stageProgress: 0,
      log: [],
    }),
  );
  if (start && moldeId) created.forEach((p) => jobs.enqueue(p));
  res.json(created.map(publicProject));
});

// Configuração (rascunho) e SEO/roteiro (pronto).
app.put('/api/projects/:id', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  const b = req.body || {};
  if (BUSY.includes(p.status)) return res.status(409).json({ error: 'Este vídeo está em produção agora.' });
  if ('moldeId' in b) {
    if (b.moldeId && !store.get('moldes', b.moldeId)) return res.status(400).json({ error: 'Formato não encontrado.' });
    if (p.moldeId !== (b.moldeId || null)) p.targets = null; // o novo formato define onde postar
    p.moldeId = b.moldeId || null;
  }
  if ('targets' in b) p.targets = cleanTargets(b.targets, store.get('moldes', p.moldeId));
  if ('language' in b) p.lang = cleanLang(b);
  Object.assign(p, storyChoice(b, true));
  if (typeof b.brief === 'string' && !p.pkg) p.brief = b.brief.trim() ? STR(b.brief.trim(), 6000) : null;
  if (Array.isArray(b.postedTo)) p.postedTo = ids(b.postedTo).filter((id) => store.get('profiles', id));
  if ('resolution' in b) p.resolution = b.resolution && /^\d{3,4}x\d{3,4}$/.test(b.resolution) ? b.resolution : null;
  if ('makeThumb' in b) p.makeThumb = !!b.makeThumb;
  if ('styleId' in b) p.styleId = b.styleId || null;
  if (p.pkg) {
    if (typeof b.title === 'string') p.pkg.title = b.title.slice(0, 100);
    if (typeof b.description === 'string') p.pkg.description = b.description.slice(0, 5000);
    if (Array.isArray(b.tags)) p.pkg.tags = b.tags.map(String).slice(0, 30);
    if (typeof b.thumbnailText === 'string') p.pkg.thumbnailText = b.thumbnailText;
    if (Array.isArray(b.scenes)) p.pkg.scenes = b.scenes.filter((s) => s.narration?.trim()).map((s, i) => ({ ...(p.pkg.scenes[i] || {}), narration: s.narration, onScreen: s.onScreen || '' }));
    p.title = p.pkg.title;
  } else if (typeof b.title === 'string' && b.title.trim()) {
    p.topic = p.title = b.title.trim();
  }
  if (typeof b.scheduledFor === 'string') p.scheduledFor = new Date(b.scheduledFor).toISOString();
  store.save();
  res.json(publicProject(p));
});

app.post('/api/projects/:id/start', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  if (!['rascunho', 'erro'].includes(p.status)) return res.status(409).json({ error: 'Este vídeo já foi produzido ou está na fila.' });
  jobs.enqueue(p);
  res.json(publicProject(p));
});
app.post('/api/projects/start-all', (req, res) => {
  const ready = store.list('projects').filter((p) => p.status === 'rascunho' && p.moldeId);
  ready.forEach((p) => jobs.enqueue(p));
  res.json({ started: ready.length, missingMolde: store.list('projects').filter((p) => p.status === 'rascunho' && !p.moldeId).length });
});
app.post('/api/projects/:id/redo', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  if (BUSY.includes(p.status)) return res.status(409).json({ error: 'Este vídeo está em produção agora.' });
  if (req.body?.full) {
    p.pkg = null;
    fs.rmSync(path.join(store.PROJECTS_DIR, p.id), { recursive: true, force: true });
  }
  jobs.enqueue(p);
  res.json(publicProject(p));
});

app.post('/api/projects/:id/upload', async (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  if (p.status !== 'pronto' || !p.video) return res.status(400).json({ error: 'O vídeo ainda não está pronto.' });
  try {
    res.json(await jobs.doUpload(p, req.body || {}));
  } catch (err) {
    p.status = 'pronto';
    p.error = err.message;
    store.save();
    throw err;
  }
});
app.post('/api/projects/:id/unqueue', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  p.inUploadQueue = false;
  store.save();
  res.json(publicProject(p));
});
app.post('/api/projects/:id/requeue', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  p.inUploadQueue = true;
  p.autoUploadFailed = false;
  jobs.assignSlot(p, true);
  jobs.kickUploads();
  res.json(publicProject(p));
});
app.post('/api/projects/:id/thumb', express.raw({ type: () => true, limit: '30mb' }), async (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  if (!req.body?.length) return res.status(400).json({ error: 'Envie uma imagem.' });
  const dir = jobs.projectDir(p);
  const tmp = path.join(dir, 'upload_thumb' + (String(req.query.name || '').match(/\.[a-z0-9]+$/i)?.[0] || '.img'));
  fs.writeFileSync(tmp, req.body);
  try {
    await importThumbnail(tmp, path.join(dir, 'thumbnail.jpg'));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  p.thumb = `/media/${p.id}/thumbnail.jpg`;
  p.thumbAt = Date.now();
  if (p.options) p.options.thumb = null;
  store.save();
  res.json(publicProject(p));
});
// 3 títulos e 3 thumbs modelados num vídeo de referência (url opcional: troca a referência).
const making = new Set();
app.post('/api/projects/:id/options', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  if (!p.pkg || !p.video) return res.status(400).json({ error: 'O vídeo ainda não está pronto.' });
  if (BUSY.includes(p.status) || p.status === 'na fila') return res.status(409).json({ error: 'Este vídeo está em produção agora.' });
  if (making.has(p.id)) return res.status(409).json({ error: 'As opções deste vídeo já estão sendo criadas.' });
  const url = STR(req.body?.url, 600).trim();
  if (url && !opcoes.cleanUrl(url)) return res.status(400).json({ error: 'Cole um link completo, começando com https://' });
  making.add(p.id);
  res.json(storyRoutes.startTask('opcoes', `Títulos e thumbs: ${p.title.slice(0, 60)}`, async (step) => {
    try { await opcoes.makeOptions({ p, molde: store.get('moldes', p.moldeId), dir: jobs.projectDir(p), url: url || null, step }); } finally { making.delete(p.id); }
    return { id: p.id };
  }, { projectId: p.id }));
});
app.post('/api/projects/:id/options/pick', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  if (BUSY.includes(p.status)) return res.status(409).json({ error: 'Este vídeo está em produção agora.' });
  try { opcoes.pick(p, jobs.projectDir(p), req.body || {}); } catch (e) { return res.status(400).json({ error: e.message }); }
  res.json(publicProject(p));
});
app.post('/api/projects/:id/open', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  const dir = jobs.projectDir(p);
  if (req.query.dry !== '1' && IS_WIN) spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
  res.json({ ok: true, dir });
});
// Baixar para subir à mão no YouTube Studio (não gasta a cota da API).
app.get('/api/projects/:id/download/:what', (req, res) => {
  const p = getP(req, res);
  if (!p) return;
  const dir = jobs.projectDir(p);
  const base = (p.pkg?.title || p.title || 'video').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'video';
  const { what } = req.params;
  if (what === 'video' || what === 'thumb') {
    const file = path.join(dir, what === 'video' ? 'video.mp4' : 'thumbnail.jpg');
    if (!fs.existsSync(file)) return res.status(404).json({ error: what === 'video' ? 'O vídeo ainda não foi renderizado.' : 'Este vídeo não tem thumbnail.' });
    return res.download(file, `${base}${what === 'video' ? '.mp4' : ' - thumbnail.jpg'}`);
  }
  if (what === 'seo') {
    const k = p.pkg || {};
    const when = p.scheduledFor ? new Date(p.scheduledFor).toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' }) : '';
    const txt = [
      'TÍTULO', k.title || p.title || '', '',
      ...(k.altTitles?.length ? ['TÍTULOS ALTERNATIVOS', ...k.altTitles.map((t) => '- ' + t), ''] : []),
      'DESCRIÇÃO', k.description || '', '',
      'TAGS (cole no campo Tags do YouTube Studio)', (k.tags || []).join(', '), '',
      ...(when ? ['PUBLICAÇÃO PROGRAMADA', when, ''] : []),
      'LEMBRETE', 'No YouTube Studio, em "Mais opções", marque "Conteúdo alterado ou sintético: Sim".',
    ].join('\r\n');
    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.attachment(`${base} - SEO.txt`);
    return res.send('﻿' + txt);
  }
  res.status(400).json({ error: 'Use video, thumb ou seo.' });
});

app.delete('/api/projects/:id', (req, res) => {
  const p = store.get('projects', req.params.id);
  if (p && BUSY.includes(p.status)) return res.status(409).json({ error: 'Espere a produção terminar para remover.' });
  if (p) fs.rmSync(path.join(store.PROJECTS_DIR, p.id), { recursive: true, force: true });
  res.json({ ok: store.remove('projects', req.params.id) });
});
app.get('/api/quota', (req, res) => res.json(jobs.quota()));

// ---------- Canais (OAuth) ----------
const pendingStates = new Set();
app.get('/api/oauth/start', (req, res) => {
  const state = crypto.randomBytes(12).toString('hex');
  pendingStates.add(state);
  res.json({ url: yt.authUrl(REDIRECT, state) });
});
// Primeiro canal conectado: os formatos de YouTube que estão sem canal passam a usar ele.
async function finishChannel(code) {
  const ch = await yt.finishAuth(code, REDIRECT);
  if (store.list('channels').length === 1) {
    for (const m of store.list('moldes')) {
      if (!m.channelIds?.length && m.platforms?.some((x) => x === 'youtube' || x === 'shorts')) store.update('moldes', m.id, { channelIds: [ch.id] });
    }
  }
  return ch;
}
// Pelo site da VPS o Google devolve o login para 127.0.0.1 (o aparelho da pessoa) e a página não abre:
// a pessoa cola aqui o endereço dessa página.
app.post('/api/oauth/finish', async (req, res) => {
  let q;
  try { q = new URL(String(req.body?.url || '').trim()).searchParams; } catch { return res.status(400).json({ error: 'Cole o endereço inteiro da página, começando com http://127.0.0.1' }); }
  if (q.get('error')) return res.status(400).json({ error: 'O login foi cancelado no Google. Tente de novo.' });
  const [code, state] = [q.get('code'), q.get('state')];
  if (!code || !state) return res.status(400).json({ error: 'Esse endereço não é o da página final do login do Google.' });
  if (!pendingStates.has(state)) return res.status(400).json({ error: 'Esse login já foi usado ou venceu. Clique em conectar de novo.' });
  pendingStates.delete(state);
  try {
    const ch = await finishChannel(code);
    refreshChannel(ch).catch(() => {});
    res.json({ id: ch.id, title: ch.title });
  } catch (err) {
    console.log('Conexão do canal: ' + err.message);
    res.status(400).json({ error: err.message });
  }
});
app.get('/oauth/callback', async (req, res) => {
  const { code, state, error } = req.query;
  // Só fecha sozinha (e avisa o app) quando deu certo; com erro, a mensagem fica na tela.
  const page = (msg, ok = false) => `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;background:#0a0a0a;color:#f5f5f5;display:grid;place-items:center;height:100vh"><div style="text-align:center"><h2>${msg}</h2><p style="color:#8c8c8c">Você já pode fechar esta janela.</p>${ok ? `<script>setTimeout(()=>{try{window.opener&&window.opener.postMessage('faisca-oauth','*')}catch(e){};window.close()},1200)</script>` : ''}</div>`;
  if (error) return res.send(page('Login cancelado.'));
  if (!pendingStates.has(state)) return res.status(400).send(page('Sessão de login inválida. Tente de novo.'));
  pendingStates.delete(state);
  try {
    const ch = await finishChannel(code);
    res.send(page(`Canal "${ch.title}" conectado!`, true));
    refreshChannel(ch).catch(() => {});
  } catch (err) {
    console.log('Conexão do canal: ' + err.message);
    res.send(page('Erro: ' + String(err.message).replace(/[<>&]/g, ' ')));
  }
});
const publicChannel = ({ refreshToken, accessToken, accessExpires, ...c }) => c;
app.get('/api/channels', (req, res) => res.json(store.list('channels').map(publicChannel)));
app.delete('/api/channels/:id', (req, res) => {
  for (const m of store.list('moldes')) if (m.channelIds?.includes(req.params.id)) m.channelIds = m.channelIds.filter((x) => x !== req.params.id);
  res.json({ ok: store.remove('channels', req.params.id) });
});

// ---------- Painel ----------
async function refreshChannel(ch) {
  const stats = await yt.channelStats(ch);
  store.update('channels', ch.id, { stats });
  return stats;
}
app.post('/api/channels/:id/refresh', async (req, res) => {
  const ch = store.get('channels', req.params.id);
  if (!ch) return res.status(404).json({ error: 'Canal não encontrado.' });
  res.json(await refreshChannel(ch));
});
// O painel recebe as séries diárias e calcula qualquer período no navegador.
app.get('/api/dashboard', async (req, res) => {
  let sales = [];
  let kiwifyError = null;
  if (process.env.FAISCA_DEMO && store.getDb().demoSales) {
    sales = store.getDb().demoSales;
  } else if (kiwify.configured()) {
    try {
      sales = await kiwify.sales({ force: req.query.force === '1' });
    } catch (err) {
      kiwifyError = err.message;
    }
  }
  const moldes = store.list('moldes');
  res.json({
    channels: store.list('channels').map((c) => {
      const linked = moldes.filter((m) => m.channelIds?.includes(c.id));
      return {
        ...publicChannel(c),
        products: linked.filter((m) => m.productName || m.kiwifyProductId).map((m) => ({ name: m.productName, kiwifyProductId: m.kiwifyProductId })),
        produced: store.list('projects').filter((p) => p.upload?.channelId === c.id).length,
      };
    }),
    sales,
    kiwify: kiwify.configured() || !!(process.env.FAISCA_DEMO && store.getDb().demoSales),
    kiwifyError,
    ledger: store.list('ledger'),
  });
});
app.post('/api/ledger', (req, res) => {
  const { channelId, type, amount, note, date } = req.body || {};
  const t = type === 'venda' ? 'fora' : type;
  if (!['fora', 'parceria'].includes(t) || !Number.isFinite(Number(amount))) return res.status(400).json({ error: 'Tipo e valor são obrigatórios.' });
  res.json(store.insert('ledger', { channelId, type: t, amount: Number(amount), note: String(note || '').slice(0, 200), date: date || new Date().toISOString().slice(0, 10) }));
});
app.delete('/api/ledger/:id', (req, res) => res.json({ ok: store.remove('ledger', req.params.id) }));

// ---------- Erros ----------
app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status && err.status < 600 ? err.status : 500).json({ error: err.message || 'Erro interno.' });
});

async function refreshAll() {
  for (const ch of store.list('channels')) {
    if (!ch.refreshToken) continue;
    await refreshChannel(ch).catch((e) => console.warn(`Painel: ${ch.title}: ${e.message}`));
  }
}
setInterval(refreshAll, 6 * 3600 * 1000);
setInterval(() => jobs.kickUploads(), 10 * 60 * 1000);

process.on('SIGINT', () => {
  store.flush();
  process.exit(0);
});

app.listen(PORT, HOST, () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`\n  ⚡ faísca rodando em ${url}\n`);
  // Migração: status antigos da primeira versão.
  for (const p of store.list('projects')) if (p.status === 'publicado' && p.upload?.publishAt && new Date(p.upload.publishAt) > new Date()) p.status = 'agendado';
  jobs.resumeInterrupted();
  refreshAll();
  checkUpdate();
  if (!process.env.FAISCA_DEMO) animate.warmUp();
  if (!process.env.NO_OPEN && IS_WIN) exec(`start "" "${url}"`);
});
