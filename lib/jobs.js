// Produção e fila de upload.
//
// Ciclo de um vídeo:
//   rascunho → na fila → roteiro → imagens → narração → edição → thumbnail
//   → pronto (entra na Fila de Upload com horário programado)
//   → enviando → agendado (publicação futura) | publicado
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as ai from './ai.js';
import * as tts from './tts.js';
import { duration } from './ff.js';
import { renderScene, concatScenes, renderThumbnail } from './render.js';
import * as animate from './animate.js';
import { fetchImage, fetchVideo } from './stock.js';
import { getStyle, mediaOf } from './styles.js';
import { makeOptions, resolveRef } from './opcoes.js';
import { uploadVideo } from './youtube.js';
import { isStory, storyContext, voiceFor, expandScene } from './story.js';
import { isEstilo, getAnim } from './estilos.js';
import { produceEstilo } from './estilo-video.js';
import * as eta from './eta.js';

export const ACTIVE = ['roteiro', 'imagens', 'narração', 'edição', 'thumbnail'];
// Modo demonstração (usado pelo supervisor para tirar prints): filas paradas.
const DEMO = !!process.env.FAISCA_DEMO;
let running = false;
let uploading = false;

export function projectDir(p) {
  const d = path.join(store.PROJECTS_DIR, p.id);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function log(p, msg) {
  p.log = [...(p.log || []), `${new Date().toLocaleTimeString('pt-BR')} — ${msg}`].slice(-80);
  store.save();
}
function set(p, patch, msg) {
  Object.assign(p, patch, { updatedAt: new Date().toISOString() });
  if (patch.status) eta.track(p, ACTIVE.includes(patch.status) ? patch.status : null);
  if (msg) log(p, msg);
  store.save();
}

// Roteiro escrito à mão → cenas de ~45 palavras, respeitando parágrafos e frases.
export function manualPackage(topic, text) {
  const sentences = text.replace(/\r/g, '').split(/\n{2,}|(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const scenes = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur + ' ' + s).split(/\s+/).length > 50) {
      scenes.push(cur);
      cur = s;
    } else cur = cur ? cur + ' ' + s : s;
  }
  if (cur) {
    if (scenes.length && cur.split(/\s+/).length < 12) scenes[scenes.length - 1] += ' ' + cur;
    else scenes.push(cur);
  }
  return {
    title: topic.slice(0, 95),
    altTitles: [],
    description: '',
    tags: [],
    thumbnailText: topic.split(/\s+/).slice(0, 4).join(' '),
    thumbnailQuery: topic,
    scenes: scenes.map((n) => ({ narration: n, onScreen: n.split(/\s+/).slice(0, 5).join(' '), imageQuery: topic })),
  };
}

// Resolução efetiva: a do projeto ou a do molde.
export function resolutionOf(p, molde) {
  if (p.resolution) return p.resolution;
  return molde?.format === '9:16' ? '1080x1920' : '1920x1080';
}

// Canal do YouTube que recebe o vídeo: o escolhido antes de produzir ou o
// primeiro canal do formato (só se o vídeo vai para YouTube ou Shorts).
export function channelFor(p) {
  const molde = store.get('moldes', p.moldeId);
  const platforms = p.targets?.platforms || molde?.platforms || [];
  if (!platforms.some((x) => x === 'youtube' || x === 'shorts')) return null;
  const id = p.targets?.channelId || molde?.channelIds?.[0] || molde?.channelId;
  return id ? store.get('channels', id) : null;
}

// Fundos de uma cena com vídeos: um trecho a cada ~6 s, na ordem da fala.
async function sceneMedia({ dir, i, scene, media, vertical }) {
  const o = vertical ? 'portrait' : 'landscape';
  const sec = scene.narration.split(/\s+/).length / 2.4;
  const n = Math.max(1, Math.min(6, Math.round(sec / 6)));
  const qs = scene.mediaQueries?.length ? scene.mediaQueries : [scene.imageQuery];
  const out = [];
  for (let k = 0; k < n; k++) {
    const q = qs[k % qs.length] || scene.imageQuery;
    const mp4 = path.join(dir, `m_${i}_${k}.mp4`), jpg = path.join(dir, `m_${i}_${k}.jpg`);
    const wantPhoto = media === 'mix' && (i + k) % 2 === 1;
    const video = async () => (fs.existsSync(mp4) || (await fetchVideo(q, mp4, o, sec / n)) ? { type: 'video', file: mp4 } : null);
    const photo = async () => (fs.existsSync(jpg) || (await fetchImage(q, jpg, o)) || (await fetchImage(scene.imageQuery, jpg, o)) ? { type: 'photo', file: jpg } : null);
    const m = wantPhoto ? (await photo()) || (await video()) : (await video()) || (await photo());
    if (m) out.push(m);
  }
  return out;
}

async function produce(p) {
  const base = store.get('moldes', p.moldeId);
  if (!base) throw new Error('Escolha um formato para este vídeo.');
  const molde = { ...base, ...(p.lang || {}), platforms: p.targets?.platforms?.length ? p.targets.platforms : base.platforms };
  const style = getStyle(p.styleId || molde.styleId);
  const format = resolutionOf(p, molde);
  const vertical = (() => { const [w, h] = format.split('x').map(Number); return h > w; })();
  const dir = projectDir(p);
  eta.begin(p);
  const stage = (status, stageProgress, msg) => set(p, { status, stageProgress }, msg);

  const media = mediaOf(style, molde);
  const anim = isEstilo(style) ? getAnim(style.anim) : null;
  const story = anim || isStory(style) ? storyContext(p, molde, style) : null;

  // 1) Roteiro + SEO (ou a revisão pedida na aprovação)
  if (p.pkg && p.reviseFeedback) {
    stage('roteiro', 0, `Refazendo com o seu pedido: "${p.reviseFeedback}"…`);
    const pkg = await ai.revisePackage({ pkg: p.pkg, feedback: p.reviseFeedback, molde, story, topic: p.topic, anim });
    p.revisions = [...(p.revisions || []), { at: new Date().toISOString(), feedback: p.reviseFeedback, title: p.pkg.title }].slice(-20);
    for (const f of fs.readdirSync(dir)) if (/^(voice_\d+\.(wav|words\.json)|img_\d+\.jpg|m_\d+_\d+\.(jpg|mp4)|video\.mp4|thumbnail\.jpg)$/.test(f)) fs.rmSync(path.join(dir, f), { force: true });
    // estilo de animação: a animação é refeita a partir da atual, com o mesmo pedido
    const html = path.join(dir, 'anim.html');
    if (anim && fs.existsSync(html)) { fs.renameSync(html, html + '.old'); p.animFeedback = p.reviseFeedback; }
    set(p, { pkg, title: pkg.title, reviseFeedback: null }, `Roteiro revisado: ${pkg.scenes.length} cenas.`);
  }
  // trocou para um estilo de animação: o roteiro precisa de elenco e cenários
  if (anim && p.pkg && p.pkg.kind !== 'estilo' && !p.manualScript) p.pkg = null;
  if (!p.pkg) {
    stage('roteiro', 0, 'Escrevendo roteiro, título, descrição e tags…');
    await resolveRef(p, molde, dir).catch(() => null);
    p.pkg = p.manualScript ? manualPackage(p.topic, p.manualScript) : await ai.writeVideoPackage({ topic: p.topic, brief: p.brief, reference: p.reference, molde, story, anim, media });
    set(p, { title: p.pkg.title }, `Roteiro pronto: ${p.pkg.scenes.length} cenas.`);
  }
  const thumbFile = path.join(dir, 'thumbnail.jpg');
  if (anim) {
    await produceEstilo({ p, molde, style, story, dir, format, set: (patch, msg) => set(p, patch, msg), stage, phase: (name) => eta.track(p, name) });
  } else {
    const scenes = p.pkg.scenes;

    const animated = style.engine === 'animado';

    // 2) Imagens (no motor animado, só para as cenas do tipo "imagem")
    if (!story && media && media !== 'photo') {
      stage('imagens', 0, media === 'mix' ? 'Buscando vídeos e fotos…' : 'Buscando vídeos…');
      const n = { video: 0, photo: 0 };
      for (let i = 0; i < scenes.length; i++) {
        scenes[i].media = await sceneMedia({ dir, i, scene: scenes[i], media, vertical });
        for (const m of scenes[i].media) n[m.type]++;
        set(p, { stageProgress: Math.round((100 * (i + 1)) / scenes.length) });
      }
      log(p, n.video || n.photo ? `${n.video} vídeo(s) e ${n.photo} foto(s) no fundo.` : 'Não achei vídeos nem fotos (confira a chave do Pixabay em Configurações): usando degradê.');
    } else if (!story && (style.bgType === 'stock' || animated)) {
      stage('imagens', 0, 'Buscando imagens…');
      let found = 0;
      for (let i = 0; i < scenes.length; i++) {
        if (animated && scenes[i].visual?.type !== 'imagem') { set(p, { stageProgress: Math.round((100 * (i + 1)) / scenes.length) }); continue; }
        const img = path.join(dir, `img_${i}.jpg`);
        if (fs.existsSync(img)) scenes[i].image = img;
        else scenes[i].image = (await fetchImage(scenes[i].imageQuery || p.topic, img, vertical ? 'portrait' : 'landscape')) || null;
        if (scenes[i].image) found++;
        set(p, { stageProgress: Math.round((100 * (i + 1)) / scenes.length) });
      }
      log(p, found ? `${found} imagem(ns) encontrada(s).` : animated ? 'Sem fotos (configure a chave do Pexels para cenas com foto): usando animações.' : 'Sem chave Pexels: usando fundos em gradiente.');
    }

    // 3) Narração
    stage('narração', 0, 'Gerando a voz…');
    for (let i = 0; i < scenes.length; i++) {
      const wav = path.join(dir, `voice_${i}.wav`);
      const v = voiceFor(scenes[i], molde, story);
      await tts.synth(v.voice, scenes[i].narration, wav, v.rate);
      scenes[i].audio = wav;
      scenes[i].duration = await duration(wav);
      set(p, { stageProgress: Math.round((100 * (i + 1)) / scenes.length) });
    }

    // 4) Edição
    stage('edição', 0, animated ? `Animando as cenas no estilo "${style.name}" (pode levar alguns minutos)…` : `Montando as cenas no estilo "${style.name}"…`);
    if (animated) {
      let last = -1;
      await animate.renderVideo({
        p, dir, scenes: story ? scenes.map((s) => ({ ...s, story: expandScene(s, story) })) : scenes, style, format,
        onProgress: (x) => { const pct = Math.floor(x * 100); if (pct !== last) { last = pct; set(p, { stageProgress: pct }); } },
      });
    } else {
      const files = [];
      for (let i = 0; i < scenes.length; i++) {
        files.push(await renderScene({ dir, index: i, scene: scenes[i], style, format }));
        set(p, { stageProgress: Math.round((100 * (i + 1)) / scenes.length) });
      }
      await concatScenes(dir, files, path.join(dir, 'video.mp4'));
    }

    // 5) Thumbnail
    if (p.makeThumb !== false) {
      stage('thumbnail', 50, 'Criando thumbnail…');
      const bgImg = path.join(dir, 'thumb_bg.jpg');
      const bg = fs.existsSync(bgImg) ? bgImg : await fetchImage(p.pkg.thumbnailQuery || p.topic, bgImg, 'landscape');
      if (animated) {
        const icon = scenes.find((s) => s.visual?.icon)?.visual.icon;
        await animate.renderThumb({ p, dir, text: p.pkg.thumbnailText || p.pkg.title, icon, image: bg, style });
      } else await renderThumbnail({ dir, text: p.pkg.thumbnailText || p.pkg.title, style, image: bg });
    }

  }

  // 6) 3 títulos e 3 thumbs modelados na referência. Se falhar, o vídeo sai do mesmo jeito.
  stage('thumbnail', 0, 'Criando 3 títulos e 3 thumbs…');
  eta.track(p, 'opções');
  try {
    p.durationSec = Math.round(await duration(path.join(dir, 'video.mp4')));
    const o = await makeOptions({ p, molde, dir });
    log(p, `${o.titles.length} títulos e ${o.thumbs.length} thumbs prontos${o.ref?.title ? ` no modelo de "${o.ref.title.slice(0, 70)}"` : ''}.`);
  } catch (err) {
    log(p, `Não consegui criar as opções de título e thumb: ${String(err.message).slice(0, 200)}`);
  }

  for (const f of fs.readdirSync(dir)) {
    if (/^(scene_\d+\.mp4|fg_.*\.txt|c_.*\.txt|h_.*\.txt|concat\.txt|voice_\d+\.txt|thumb_text\.txt|anim\.mp4|mix\.wav|anim\.html\.old|m_\d+_\d+\.mp4)$/.test(f)) try { fs.rmSync(path.join(dir, f), { force: true }); } catch {} // arquivo em uso não estraga o vídeo pronto
  }
  for (const s of p.pkg.scenes) delete s.media;
  const total = await duration(path.join(dir, 'video.mp4'));
  eta.finish(p, total);
  // Antes da fila de upload, o dono aprova ou pede ajustes com um prompt.
  set(p, {
    status: 'revisão',
    stageProgress: 100,
    durationSec: Math.round(total),
    video: `/media/${p.id}/video.mp4`,
    thumb: fs.existsSync(thumbFile) ? `/media/${p.id}/thumbnail.jpg` : null,
    renderedAt: Date.now(),
    inUploadQueue: false,
  }, `Vídeo pronto (${Math.floor(total / 60)}min ${Math.round(total % 60)}s). Aguardando sua aprovação.`);
}

// Aprovado → entra na fila de upload com o próximo horário livre.
export function approve(p) {
  set(p, { status: 'pronto', inUploadQueue: true, approvedAt: new Date().toISOString() }, 'Aprovado. Entrou na fila de upload.');
  assignSlot(p);
  kickUploads();
}
// Refazer com um prompt: reescreve o roteiro a partir do pedido e produz de novo.
export function revise(p, feedback) {
  if (!p.pkg) throw new Error('Esse vídeo ainda não tem roteiro para ajustar.');
  set(p, { reviseFeedback: String(feedback).slice(0, 4000), inUploadQueue: false }, `Pedido de ajuste: ${feedback}`);
  enqueue(p);
}

// ---------- Horários de postagem ----------
// Cada molde tem horários (ex.: "12:00, 18:00"). O vídeo pronto recebe o próximo
// horário livre do canal, a partir de 1 hora no futuro.
export function parseTimes(s) {
  const list = String(s || '12:00').split(/[,;\s]+/).map((t) => /^(\d{1,2})(?::(\d{2}))?h?$/.exec(t.trim())).filter(Boolean)
    .map((m) => [Math.min(23, +m[1]), Math.min(59, +(m[2] || 0))]);
  return list.length ? list.sort((a, b) => a[0] * 60 + a[1] - (b[0] * 60 + b[1])) : [[12, 0]];
}

export function nextSlot(molde, taken, from = Date.now() + 3600000) {
  const times = parseTimes(molde?.postTimes);
  const takenSet = new Set(taken.map((t) => new Date(t).getTime()));
  const d = new Date(from);
  for (let day = 0; day < 400; day++) {
    for (const [h, m] of times) {
      const c = new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h, m, 0, 0).getTime();
      if (c >= from && !takenSet.has(c)) return new Date(c).toISOString();
    }
  }
  return new Date(from).toISOString();
}

function takenSlots(channelKey, exceptId) {
  return store.list('projects')
    .filter((x) => x.id !== exceptId && x.scheduledFor && (x.inUploadQueue || x.status === 'agendado') && channelKeyOf(x) === channelKey)
    .map((x) => x.scheduledFor);
}
function channelKeyOf(p) {
  return channelFor(p)?.id || `molde:${p.moldeId}`;
}

export function assignSlot(p, force = false) {
  if (!force && p.scheduledFor && new Date(p.scheduledFor).getTime() > Date.now() + 15 * 60000) return p.scheduledFor;
  const molde = store.get('moldes', p.moldeId);
  p.scheduledFor = nextSlot(molde, takenSlots(channelKeyOf(p), p.id));
  store.save();
  return p.scheduledFor;
}

// ---------- Cota diária de upload ----------
// Cada upload gasta 1.600 das 10.000 unidades diárias da API → 6 por dia.
// A cota zera à meia-noite do horário do Pacífico.
function pacificDate(t = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(t));
}
export function quota() {
  const limit = Math.max(1, parseInt(store.config().dailyUploadLimit, 10) || 6);
  const today = pacificDate();
  const used = store.list('uploadsLog').filter((u) => pacificDate(new Date(u.at).getTime()) === today).length;
  // minutos até a próxima meia-noite do Pacífico
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
  const ph = +parts.find((x) => x.type === 'hour').value;
  const pm = +parts.find((x) => x.type === 'minute').value;
  const minutesLeft = 24 * 60 - (ph * 60 + pm);
  return { used, limit, left: Math.max(0, limit - used), resetInHours: Math.max(1, Math.ceil(minutesLeft / 60)) };
}

export async function doUpload(p, opts = {}) {
  const molde = store.get('moldes', p.moldeId);
  const channel = opts.channelId ? store.get('channels', opts.channelId) : channelFor(p);
  if (!channel) throw new Error('Este vídeo não vai para nenhum canal do YouTube. Vincule um canal no formato (aba Formatos) ou baixe o vídeo para postar à mão.');
  const isShort = (p.targets?.platforms || molde?.platforms || []).includes('shorts');
  const lang = p.lang?.languageCode || molde?.languageCode || '';
  const q = quota();
  if (q.left <= 0) throw new Error(`Limite diário de uploads atingido (${q.used}/${q.limit}). Zera em ${q.resetInHours}h.`);
  const dir = projectDir(p);
  let publishAt = opts.publishAt !== undefined ? opts.publishAt : p.scheduledFor;
  if (publishAt && new Date(publishAt).getTime() < Date.now() + 15 * 60000) publishAt = null; // horário já passou → publica agora
  set(p, { status: 'enviando' }, `Enviando para "${channel.title}"…`);
  const thumb = path.join(dir, 'thumbnail.jpg');
  const r = await uploadVideo(channel, {
    file: path.join(dir, 'video.mp4'),
    thumbnail: fs.existsSync(thumb) ? thumb : null,
    title: p.pkg.title,
    description: isShort && !/#shorts/i.test(p.pkg.description || '') ? `${p.pkg.description || ''}\n\n#Shorts`.trim() : p.pkg.description,
    tags: p.pkg.tags,
    privacy: opts.privacy || molde?.privacy || 'public',
    publishAt,
    language: lang,
    categoryId: molde?.categoryId || '22',
  });
  store.getDb().uploadsLog.push({ at: new Date().toISOString(), projectId: p.id });
  set(p, {
    status: publishAt ? 'agendado' : 'publicado',
    inUploadQueue: false,
    error: null,
    upload: { ...r, channelId: channel.id, channelTitle: channel.title, at: new Date().toISOString(), publishAt },
  }, `Enviado: ${r.url}${publishAt ? ` (publica em ${new Date(publishAt).toLocaleString('pt-BR')})` : ''}${r.thumbWarning ? ' — ' + r.thumbWarning : ''}`);
  return r;
}

// Envio automático: moldes com "postar sozinho" sobem os vídeos da fila,
// em ordem de horário, enquanto houver cota.
export function kickUploads() {
  if (uploading || DEMO) return;
  uploading = true;
  (async () => {
    try {
      for (;;) {
        if (quota().left <= 0) break;
        const next = store.list('projects')
          .filter((p) => p.status === 'pronto' && p.inUploadQueue && store.get('moldes', p.moldeId)?.autoUpload && channelFor(p) && !p.autoUploadFailed)
          .sort((a, b) => String(a.scheduledFor).localeCompare(String(b.scheduledFor)))[0];
        if (!next) break;
        try {
          await doUpload(next);
        } catch (err) {
          set(next, { status: 'pronto', error: `Upload automático falhou: ${err.message}`, autoUploadFailed: true }, `Upload automático falhou: ${err.message}`);
        }
      }
    } finally {
      uploading = false;
    }
  })();
}

// ---------- Fila de produção ----------
export function enqueue(p) {
  if (!p.moldeId) throw new Error('Escolha um formato antes de produzir.');
  set(p, { status: 'na fila', stageProgress: 0, error: null, queuedAt: Date.now() });
  kick();
}

export function kick() {
  if (running || DEMO) return;
  running = true;
  (async () => {
    try {
      for (;;) {
        const next = store.list('projects').filter((x) => x.status === 'na fila').sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0))[0];
        if (!next) break;
        try {
          await produce(next);
        } catch (err) {
          set(next, { status: 'erro', error: err.message }, `Erro: ${err.message}`);
        }
      }
    } finally {
      running = false;
    }
  })();
}

export function resumeInterrupted() {
  if (DEMO) return;
  for (const p of store.list('projects')) {
    if (ACTIVE.includes(p.status) || p.status === 'voz') {
      p.status = 'na fila';
      log(p, 'Retomado após reinício do app.');
    }
    if (p.status === 'enviando') {
      p.status = 'pronto';
      log(p, 'Envio interrompido pelo reinício: envie de novo.');
    }
    if (p.status === 'pronto' && p.inUploadQueue !== false && !p.scheduledFor) {
      p.inUploadQueue = true;
      assignSlot(p);
    }
  }
  store.save();
  kick();
  kickUploads();
}
