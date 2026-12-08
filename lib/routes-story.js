// Rotas das histórias animadas: vídeos de referência por canal (com análise
// de câmera, roteiro, animação e personagens), personagens e cenários salvos,
// formato novo a partir de 3 links, prévia/aprovação do formato e
// aprovação/refação de cada vídeo pronto.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as ai from './ai.js';
import * as refs from './refs.js';
import * as jobs from './jobs.js';
import * as yt from './youtube.js';
import * as animate from './animate.js';
import { sanitizeStyle, getStyle } from './styles.js';
import { previewScenes } from './story.js';

const STR = (v, n) => String(v ?? '').slice(0, n);
const HEX = /^#[0-9a-fA-F]{6}$/;

// ---------- tarefas demoradas (a tela acompanha pelo id) ----------
const tasks = new Map();
export function startTask(kind, label, fn, meta = {}) {
  const t = { id: store.uid(), kind, label, status: 'rodando', step: '', startedAt: Date.now(), ...meta };
  tasks.set(t.id, t);
  const step = (s) => { t.step = s; };
  (async () => {
    try {
      t.result = await fn(step);
      t.status = 'ok';
    } catch (e) {
      t.status = 'erro';
      t.error = e.message;
    } finally {
      t.endedAt = Date.now();
      setTimeout(() => tasks.delete(t.id), 30 * 60000);
    }
  })();
  return t;
}
const workDir = (tag) => {
  const d = path.join(store.UPLOADS_DIR, 'work', `${tag}_${store.uid()}`);
  fs.mkdirSync(d, { recursive: true });
  return d;
};

// Baixa + mede + analisa um link. Guarda a análise no vídeo de referência, se houver.
async function analyzeUrl(url, step, label = '') {
  const work = workDir('ref');
  try {
    step(`${label}Baixando o vídeo…`);
    const data = await refs.collect(url, work, { frames: 8 });
    step(`${label}Analisando câmera, roteiro e animação (${data.rhythm.cuts} cortes, plano médio de ${data.rhythm.avgShotSec}s)…`);
    const analysis = await ai.analyzeReference(data);
    return { meta: data.meta, rhythm: data.rhythm, analysis };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// Desenho de personagem/cenário pela IA (fica salvo; dá para redesenhar).
async function drawCharacter(c, look) {
  const d = await ai.drawCharacter({ name: c.name, about: c.about, appearance: c.appearance, look });
  store.update('characters', c.id, { drawing: { color: HEX.test(d.color) ? d.color : c.color || '#888888', parts: d.parts }, drawnAt: Date.now() });
}
async function drawCenario(s, palette, look) {
  const d = await ai.drawSetting({ name: s.name, description: s.about, palette, look });
  const layers = (d.layers || []).filter((l) => l?.svg).map((l) => ({ depth: Math.min(1, Math.max(0, Number(l.depth) || 0)), svg: String(l.svg) })).sort((a, b) => a.depth - b.depth);
  store.update('cenarios', s.id, { drawing: { layers, sky: (d.sky || []).filter((x) => HEX.test(x)).slice(0, 2), light: HEX.test(d.light) ? d.light : '#f4a261', ambient: d.ambient || 'none', groundY: Number(d.groundY) || 900 }, drawnAt: Date.now() });
}

const charFields = (b) => {
  const o = {};
  for (const [k, n] of [['name', 60], ['about', 800], ['appearance', 800], ['voice', 200], ['role', 120]]) if (k in b) o[k] = STR(b[k], n).trim();
  if ('voiceRate' in b) o.voiceRate = Math.max(-5, Math.min(5, Number(b.voiceRate) || 0));
  if ('color' in b && HEX.test(b.color)) o.color = b.color;
  if ('main' in b) o.main = !!b.main;
  return o;
};
const cenFields = (b) => {
  const o = {};
  for (const [k, n] of [['name', 60], ['about', 1500]]) if (k in b) o[k] = STR(b[k], n).trim();
  return o;
};

export function register(app, { pickFormato, FORMATO_DEFAULT }) {
  app.get('/api/tasks/:id', (req, res) => {
    const t = tasks.get(req.params.id);
    t ? res.json(t) : res.status(404).json({ error: 'Tarefa não encontrada (o app pode ter reiniciado).' });
  });
  app.get('/api/tasks', (req, res) => res.json([...tasks.values()].filter((t) => t.status === 'rodando' || Date.now() - t.endedAt < 60000)));

  // ---------- Vídeos de referência (cada um ligado a um canal) ----------
  // Guardados em "myLinks" (nome antigo). Aceitam YouTube, TikTok, Instagram e Facebook.
  app.get('/api/refs', (req, res) => res.json(store.list('myLinks').filter((r) => !req.query.channelId || r.channelId === req.query.channelId)));
  app.post('/api/refs', async (req, res) => {
    const text = String(req.body?.text || '');
    const channelId = req.body?.channelId && store.get('channels', req.body.channelId) ? req.body.channelId : null;
    const urls = [...new Set(text.match(/https?:\/\/[^\s<>"']+/g) || [])];
    if (!urls.length) return res.status(400).json({ error: 'Cole um ou mais links de vídeo (YouTube, TikTok, Instagram ou Facebook).' });
    const db = store.getDb();
    const have = new Set(db.myLinks.filter((r) => r.channelId === channelId).map((r) => r.url || `https://www.youtube.com/watch?v=${r.videoId}`));
    const fresh = urls.filter((u) => !have.has(u));
    const ytIds = yt.extractVideoIds(fresh.join('\n'));
    const found = ytIds.length ? await yt.videosByIds(ytIds).catch(() => []) : [];
    const added = fresh.map((url) => {
      const vid = yt.extractVideoIds(url)[0];
      const meta = vid ? found.find((v) => v.videoId === vid) || { videoId: vid, title: 'Vídeo do YouTube', partial: true } : { title: url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80), platform: /tiktok/i.test(url) ? 'TikTok' : /instagram/i.test(url) ? 'Instagram' : /facebook|fb\.watch/i.test(url) ? 'Facebook' : 'Web' };
      return { id: store.uid(), addedAt: new Date().toISOString(), url: vid ? `https://www.youtube.com/watch?v=${vid}` : url, channelId, analysis: null, ...meta };
    });
    db.myLinks = [...added, ...db.myLinks].slice(0, 1000);
    store.save();
    res.json({ added: added.length, duplicates: urls.length - fresh.length });
  });
  app.put('/api/refs/:id', (req, res) => {
    const b = req.body || {};
    const patch = {};
    if ('channelId' in b) patch.channelId = b.channelId && store.get('channels', b.channelId) ? b.channelId : null;
    const r = store.update('myLinks', req.params.id, patch);
    r ? res.json(r) : res.status(404).json({ error: 'Referência não encontrada.' });
  });
  app.delete('/api/refs/:id', (req, res) => res.json({ ok: store.remove('myLinks', req.params.id) }));
  app.post('/api/refs/:id/analyze', (req, res) => {
    const r = store.get('myLinks', req.params.id);
    if (!r) return res.status(404).json({ error: 'Referência não encontrada.' });
    const t = startTask('analise', `Analisando "${r.title}"`, async (step) => {
      const out = await analyzeUrl(r.url || `https://www.youtube.com/watch?v=${r.videoId}`, step);
      store.update('myLinks', r.id, { analysis: out.analysis, rhythm: out.rhythm, analyzedAt: Date.now(), title: r.partial || !r.title || r.title.startsWith('http') ? out.meta.title || r.title : r.title, durationSec: out.meta.duration || r.durationSec });
      return { refId: r.id };
    }, { refId: r.id });
    res.json(t);
  });

  // ---------- Personagens ----------
  app.get('/api/characters', (req, res) => res.json(store.list('characters')));
  app.post('/api/characters', (req, res) => {
    const o = charFields(req.body || {});
    if (!o.name) return res.status(400).json({ error: 'Dê um nome ao personagem.' });
    const c = store.insert('characters', { main: true, color: '#8a8f98', voice: '', voiceRate: 0, ...o, drawing: null, fromRef: req.body?.fromRef || null });
    const t = req.body?.draw === false ? null : startTask('desenho', `Desenhando ${c.name}`, async (step) => { step('Desenhando a silhueta articulada…'); await drawCharacter(c, req.body?.look); return { characterId: c.id }; }, { characterId: c.id });
    res.json({ ...c, task: t });
  });
  app.put('/api/characters/:id', (req, res) => {
    const c = store.update('characters', req.params.id, charFields(req.body || {}));
    c ? res.json(c) : res.status(404).json({ error: 'Personagem não encontrado.' });
  });
  app.post('/api/characters/:id/draw', (req, res) => {
    const c = store.get('characters', req.params.id);
    if (!c) return res.status(404).json({ error: 'Personagem não encontrado.' });
    if (req.body?.hint) store.update('characters', c.id, { appearance: [c.appearance, req.body.hint].filter(Boolean).join('. ') });
    res.json(startTask('desenho', `Desenhando ${c.name}`, async (step) => { step('Desenhando a silhueta articulada…'); await drawCharacter(store.get('characters', c.id), req.body?.look); return { characterId: c.id }; }, { characterId: c.id }));
  });
  app.delete('/api/characters/:id', (req, res) => {
    for (const m of store.list('moldes')) if (m.castIds?.includes(req.params.id)) m.castIds = m.castIds.filter((x) => x !== req.params.id);
    res.json({ ok: store.remove('characters', req.params.id) });
  });

  // ---------- Cenários ----------
  app.get('/api/cenarios', (req, res) => res.json(store.list('cenarios')));
  app.post('/api/cenarios', (req, res) => {
    const o = cenFields(req.body || {});
    if (!o.name) return res.status(400).json({ error: 'Dê um nome ao cenário.' });
    const s = store.insert('cenarios', { ...o, drawing: null });
    const t = req.body?.draw === false ? null : startTask('desenho', `Desenhando ${s.name}`, async (step) => { step('Desenhando as camadas do cenário…'); await drawCenario(s); return { cenarioId: s.id }; }, { cenarioId: s.id });
    res.json({ ...s, task: t });
  });
  app.put('/api/cenarios/:id', (req, res) => {
    const s = store.update('cenarios', req.params.id, cenFields(req.body || {}));
    s ? res.json(s) : res.status(404).json({ error: 'Cenário não encontrado.' });
  });
  app.post('/api/cenarios/:id/draw', (req, res) => {
    const s = store.get('cenarios', req.params.id);
    if (!s) return res.status(404).json({ error: 'Cenário não encontrado.' });
    if (req.body?.hint) store.update('cenarios', s.id, { about: [s.about, req.body.hint].filter(Boolean).join('. ') });
    res.json(startTask('desenho', `Desenhando ${s.name}`, async (step) => { step('Desenhando as camadas do cenário…'); await drawCenario(store.get('cenarios', s.id)); return { cenarioId: s.id }; }, { cenarioId: s.id }));
  });
  app.delete('/api/cenarios/:id', (req, res) => {
    for (const m of store.list('moldes')) if (m.cenarioIds?.includes(req.params.id)) m.cenarioIds = m.cenarioIds.filter((x) => x !== req.params.id);
    res.json({ ok: store.remove('cenarios', req.params.id) });
  });

  // ---------- Formato novo a partir de 3 vídeos de referência ----------
  app.post('/api/moldes/from-refs', (req, res) => {
    const b = req.body || {};
    const urls = (Array.isArray(b.urls) ? b.urls : []).map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//.test(u)).slice(0, 3);
    if (!urls.length) return res.status(400).json({ error: 'Cole pelo menos um link de vídeo de referência (o ideal são 3).' });
    const base = pickFormato(b);
    const t = startTask('formato', `Criando formato a partir de ${urls.length} vídeo(s)`, async (step) => {
      const analyses = [];
      for (let i = 0; i < urls.length; i++) analyses.push(await analyzeUrl(urls[i], step, `Vídeo ${i + 1}/${urls.length}: `));
      step('Juntando as análises num formato…');
      const f = await ai.synthesizeFormat({ analyses, name: base.name, language: b.translate === false ? `o idioma original das referências (${analyses[0].analysis.language})` : b.language });
      const p = f.palette || {};
      const style = store.insert('customStyles', {
        ...sanitizeStyle({
          name: f.styleName || f.name, engine: 'animado', story: true,
          bgType: 'gradient', bgColors: [p.bg1, p.bg2], textColor: p.text, accentColor: p.accent, accent2: p.accent2,
          font: f.captions?.font, captionPos: f.captions?.position, uppercase: f.captions?.uppercase, wordsPerCaption: f.captions?.wordsPerCaption, captionSize: 54,
          look: { ...f.look, avgShotSec: f.avgShotSec || analyses[0].rhythm.avgShotSec }, camera: f.camera, notes: f.animationGuide,
        }),
        captions: f.captions?.present !== false,
        learnedFrom: analyses.map((a) => a.meta.title).join(' · '),
      });
      const cast = [];
      for (const c of (f.characters || []).slice(0, 6)) {
        step(`Desenhando personagem: ${c.name}…`);
        const ch = store.insert('characters', { name: STR(c.name, 60), about: STR(c.about, 800), appearance: STR(c.appearance, 800), main: true, color: '#8a8f98', voice: '', voiceRate: 0, drawing: null });
        await drawCharacter(ch, style.look).catch(() => {});
        cast.push(ch.id);
      }
      const cens = [];
      for (const s of (f.settings || []).slice(0, 6)) {
        step(`Desenhando cenário: ${s.name}…`);
        const cn = store.insert('cenarios', { name: STR(s.name, 60), about: STR(s.description, 1500), drawing: null });
        await drawCenario(cn, p, style.look).catch(() => {});
        cens.push(cn.id);
      }
      const m = store.insert('moldes', {
        ...FORMATO_DEFAULT, ...base,
        name: base.name || STR(f.name, 60) || 'Formato novo',
        styleId: style.id, castIds: cast, cenarioIds: cens,
        scriptGuide: STR(f.scriptGuide, 4000), animationGuide: STR(f.animationGuide, 4000),
        baseContext: base.baseContext || STR(f.baseContext, 4000),
        translate: b.translate !== false, refLanguage: analyses[0].analysis.language,
        references: analyses.map((a, i) => ({ url: urls[i], title: a.meta.title, rhythm: a.rhythm, summary: a.analysis.summary })),
        approved: false,
      });
      step('Renderizando a prévia para você aprovar…');
      await renderFormatPreview(m).catch((e) => store.update('moldes', m.id, { previewError: e.message }));
      return { moldeId: m.id };
    });
    res.json(t);
  });

  // ---------- Prévia e aprovação do formato ----------
  async function renderFormatPreview(m) {
    const style = getStyle(m.styleId);
    const vertical = m.format === '9:16';
    const dir = path.join(store.UPLOADS_DIR, 'fmtpreview');
    fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, `${m.id}.mp4`);
    const scenes = previewScenes(m);
    await animate.renderStoryPreview({ style, out, width: vertical ? 720 : 1280, height: vertical ? 1280 : 720, seconds: 10, ...(scenes ? { scenes, captions: scenes.map((s) => s.narration) } : {}) });
    return store.update('moldes', m.id, { preview: `/files/fmtpreview/${m.id}.mp4?v=${Date.now()}`, previewError: null });
  }
  app.post('/api/moldes/:id/preview', (req, res) => {
    const m = store.get('moldes', req.params.id);
    if (!m) return res.status(404).json({ error: 'Formato não encontrado.' });
    res.json(startTask('previa', `Prévia de ${m.name}`, async (step) => { step('Renderizando a prévia…'); await renderFormatPreview(m); return { moldeId: m.id }; }, { moldeId: m.id }));
  });
  app.post('/api/moldes/:id/approve', (req, res) => {
    const m = store.update('moldes', req.params.id, { approved: true, approvedAt: new Date().toISOString() });
    m ? res.json(m) : res.status(404).json({ error: 'Formato não encontrado.' });
  });
  app.post('/api/moldes/:id/adjust', (req, res) => {
    const m = store.get('moldes', req.params.id);
    if (!m) return res.status(404).json({ error: 'Formato não encontrado.' });
    const feedback = STR(req.body?.feedback, 3000).trim();
    if (!feedback) return res.status(400).json({ error: 'Escreva o que quer mudar.' });
    res.json(startTask('ajuste', `Ajustando ${m.name}`, async (step) => {
      let style = getStyle(m.styleId);
      step('Ajustando câmera, movimento e visual…');
      const a = await ai.adjustStyle({ style, guide: m.animationGuide, feedback });
      const p = a.palette || {};
      const patch = sanitizeStyle({ ...style, bgColors: [p.bg1, p.bg2], textColor: p.text, accentColor: p.accent, accent2: p.accent2, look: { ...a.look, avgShotSec: a.avgShotSec }, camera: a.camera, notes: a.animationGuide });
      if (style.id === 'base') {
        style = store.insert('customStyles', { ...patch, name: `Estilo de ${m.name}`, engine: 'animado', story: true });
        store.update('moldes', m.id, { styleId: style.id });
      } else store.update('customStyles', style.id, { ...patch, name: style.name });
      store.update('moldes', m.id, { animationGuide: STR(a.animationGuide, 4000), approved: false, adjustments: [...(m.adjustments || []), { at: new Date().toISOString(), feedback, explanation: a.explanation }].slice(-20) });
      step('Renderizando a nova prévia…');
      await renderFormatPreview(store.get('moldes', m.id));
      return { moldeId: m.id, explanation: a.explanation };
    }, { moldeId: m.id }));
  });

  // ---------- Aprovação de cada vídeo pronto ----------
  app.post('/api/projects/:id/approve', (req, res) => {
    const p = store.get('projects', req.params.id);
    if (!p) return res.status(404).json({ error: 'Vídeo não encontrado.' });
    if (p.status !== 'revisão') return res.status(409).json({ error: 'Esse vídeo não está esperando aprovação.' });
    jobs.approve(p);
    res.json(p);
  });
  app.post('/api/projects/:id/revise', (req, res) => {
    const p = store.get('projects', req.params.id);
    if (!p) return res.status(404).json({ error: 'Vídeo não encontrado.' });
    if (![...'revisão,pronto,erro'.split(',')].includes(p.status)) return res.status(409).json({ error: 'Esse vídeo está em produção agora.' });
    const feedback = STR(req.body?.feedback, 4000).trim();
    if (!feedback) return res.status(400).json({ error: 'Escreva o que quer mudar no vídeo.' });
    jobs.revise(p, feedback);
    res.json(p);
  });
}
