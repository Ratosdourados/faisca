// Motor de animação (Remotion): transforma o roteiro em cenas animadas
// (títulos cinéticos, listas, números, linhas do tempo, comparações,
// citações, conceitos ilustrados, gráficos e fotos com movimento).
// O vídeo sai sem som; depois o ffmpeg junta a narração cena a cena.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import { ffmpeg } from './ff.js';

export const FPS = 30;
const ENTRY = path.join(store.ROOT, 'animacao', 'index.jsx');
const CSS_FONTS = { arialbd: 'Arial', impact: 'Impact', consola: 'Consolas', comicbd: '"Comic Sans MS"', georgiab: 'Georgia', segoeuib: '"Segoe UI"', verdanab: 'Verdana', trebucbd: '"Trebuchet MS"' };
// Uso individual / empresa pequena: licença gratuita do Remotion.
const LICENSE = process.env.REMOTION_LICENSE_KEY || 'free-license';

let bundling = null;
async function serveUrl() {
  if (!bundling) {
    bundling = (async () => {
      const { bundle } = await import('@remotion/bundler');
      return bundle({ entryPoint: ENTRY });
    })().catch((e) => { bundling = null; throw e; });
  }
  return bundling;
}
let browserReady = null;
async function renderer() {
  const r = await import('@remotion/renderer');
  if (!browserReady) browserReady = r.ensureBrowser().catch((e) => { browserReady = null; throw e; });
  await browserReady;
  return r;
}
// Deixa o empacotamento pronto em segundo plano (o primeiro leva ~20 s).
export function warmUp() { serveUrl().catch(() => {}); }

const lum = (hex) => {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
export function themeFrom(style) {
  const font = `${CSS_FONTS[style.font] || '"Segoe UI"'}, "Segoe UI", "Segoe UI Emoji", sans-serif`;
  return {
    bg1: style.bgColors?.[0] || '#0b1220',
    bg2: style.bgColors?.[1] || style.bgColors?.[0] || '#16243d',
    ink: style.textColor || '#ffffff',
    accent: style.accentColor || '#e9c46a',
    accent2: style.accent2 || style.bgColors?.[1] || '#5b8def',
    font,
    headFont: style.headFont ? `${CSS_FONTS[style.headFont] || style.headFont}, ${font}` : font,
    uppercase: !!style.uppercase,
    light: lum(style.bgColors?.[0] || '#000000') > 0.55,
    captionPos: style.captionPos || 'bottom',
    captions: style.captions !== false,
    look: lookFrom(style.look),
  };
}

// Visual do modo "story" (cenas com personagens): silhueta, gradação, câmera.
const LOOK_DEFAULTS = { silhouette: 'solid', outline: '#07080c', grade: 'none', grain: true, letterbox: false, vignette: true, depthBlur: true, cameraEnergy: 0.5, avgShotSec: 4 };
const pick = (v, list, d) => (list.includes(v) ? v : d);
const hex = (v, d) => (/^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : d);
export function lookFrom(look) {
  const l = look && typeof look === 'object' ? look : {};
  const D = LOOK_DEFAULTS;
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);
  const num = (v, d, a, b) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(a, Math.min(b, Number(v))) : d);
  return {
    silhouette: pick(l.silhouette, ['solid', 'flat', 'outlined'], D.silhouette),
    outline: hex(l.outline, D.outline),
    grade: pick(l.grade, ['none', 'warm', 'cool', 'teal_orange', 'noir', 'sepia', 'vivid'], D.grade),
    grain: bool(l.grain, D.grain),
    letterbox: bool(l.letterbox, D.letterbox),
    vignette: bool(l.vignette, D.vignette),
    depthBlur: bool(l.depthBlur, D.depthBlur),
    cameraEnergy: num(l.cameraEnergy, D.cameraEnergy, 0, 1),
    avgShotSec: num(l.avgShotSec, D.avgShotSec, 1.5, 20),
  };
}

// Legendas: usa o tempo real de cada palavra (edge-tts) quando houver; senão distribui pelo tamanho.
export function captionChunks(narration, totalSec, wordTimes, perChunk = 6) {
  const tokens = String(narration || '').split(/\s+/).filter(Boolean);
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
  let times = null;
  const spoken = tokens.filter((t) => norm(t));
  if (Array.isArray(wordTimes) && wordTimes.length === spoken.length) {
    let k = 0;
    times = tokens.map((t) => (norm(t) ? wordTimes[k++] : null));
    for (let i = 0; i < times.length; i++) if (!times[i]) times[i] = times[i - 1] || times[i + 1] || { s: 0, e: 0.1 };
  } else {
    const usable = Math.max(0.5, totalSec - 0.35);
    const w = tokens.map((t) => t.length + 2 + (/[.!?]$/.test(t) ? 6 : /[,;:]$/.test(t) ? 3 : 0));
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    times = w.map((x) => { const s = (acc / sum) * usable; acc += x; return { s, e: (acc / sum) * usable }; });
  }
  const f = (sec) => Math.round(sec * FPS);
  const chunks = [];
  for (let i = 0; i < tokens.length; ) {
    let n = Math.min(perChunk, tokens.length - i);
    for (let j = i; j < i + n; j++) if (/[.!?;:]$/.test(tokens[j])) { n = j - i + 1; break; }
    const ws = tokens.slice(i, i + n).map((t, k) => ({ t, s: f(times[i + k].s), e: f(times[i + k].e) }));
    chunks.push({ start: ws[0].s, end: 0, words: ws });
    i += n;
  }
  chunks.forEach((c, i) => { c.end = i < chunks.length - 1 ? chunks[i + 1].start : Math.min(f(totalSec), c.words[c.words.length - 1].e + 12); });
  return chunks;
}

const fallbackVisual = (s, i) => ({ type: i === 0 ? 'titulo' : 'conceito', kicker: '', headline: s.onScreen || '', icon: '✨', items: [], number: '', quoteAuthor: '' });
const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const mediaUrl = (p, file) => `http://127.0.0.1:${Number(process.env.PORT) || 4777}/media/${p.id}/${path.basename(file)}`;

// Vídeo completo. scenes = [{ narration, onScreen, visual, audio, duration, image? }]
export async function renderVideo({ p, dir, scenes, style, format, onProgress = () => {} }) {
  const [width, height] = String(format).split('x').map(Number);
  const theme = themeFrom(style);
  const props = {
    fps: FPS,
    width: Math.round(width / 2) * 2,
    height: Math.round(height / 2) * 2,
    theme,
    scenes: scenes.map((s, i) => {
      const frames = Math.max(15, Math.round(s.duration * FPS));
      const words = readJSON(s.audio.replace(/\.wav$/, '.words.json'));
      return {
        frames,
        image: s.image && fs.existsSync(s.image) ? mediaUrl(p, s.image) : null,
        visual: s.visual || fallbackVisual(s, i),
        captions: captionChunks(s.narration, frames / FPS, words, theme.uppercase ? 4 : 6),
        ...(s.story && typeof s.story === 'object' ? { story: s.story } : {}),
      };
    }),
  };
  const { selectComposition, renderMedia } = await renderer();
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: 'Faisca', inputProps: props });
  const silent = path.join(dir, 'anim.mp4');
  await renderMedia({
    composition, serveUrl: url, inputProps: props, codec: 'h264', crf: 20, muted: true,
    concurrency: Math.max(2, os.cpus().length - 1), x264Preset: 'veryfast',
    outputLocation: silent, licenseKey: LICENSE,
    onProgress: ({ progress }) => onProgress(progress),
  });
  // Áudio: cada narração esticada/cortada para a duração exata da sua cena.
  const inputs = ['-i', 'anim.mp4'];
  const parts = [];
  props.scenes.forEach((s, i) => {
    inputs.push('-i', path.basename(scenes[i].audio));
    parts.push(`[${i + 1}:a]apad,atrim=0:${(s.frames / FPS).toFixed(4)},asetpts=N/SR/TB[a${i}]`);
  });
  fs.writeFileSync(path.join(dir, 'fg_audio.txt'), `${parts.join(';')};${props.scenes.map((_, i) => `[a${i}]`).join('')}concat=n=${props.scenes.length}:v=0:a=1[a]`, 'utf8');
  await ffmpeg([...inputs, '-/filter_complex', 'fg_audio.txt', '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart', '-shortest', 'video.mp4'], { cwd: dir });
  fs.rmSync(silent, { force: true });
  return path.join(dir, 'video.mp4');
}

export async function renderThumb({ p, dir, text, icon, image, style }) {
  const props = { text, icon: icon || '✨', image: image && fs.existsSync(image) ? mediaUrl(p, image) : null, theme: themeFrom(style) };
  const { selectComposition, renderStill } = await renderer();
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: 'Thumb', inputProps: props });
  const out = path.join(dir, 'thumbnail.jpg');
  await renderStill({ composition, serveUrl: url, inputProps: props, output: out, imageFormat: 'jpeg', jpegQuality: 92, licenseKey: LICENSE });
  return out;
}

// Prévia de 4 s (640×360) de um estilo animado, para a aba Moldes.
export async function renderPreview({ style, out }) {
  const { SAMPLE } = await import('../animacao/sample.js');
  const props = { ...SAMPLE, width: 640, height: 360, theme: themeFrom(style), scenes: [SAMPLE.scenes[0], SAMPLE.scenes[1]].map((s) => ({ ...s, frames: 60, captions: s.captions.map((c) => ({ ...c, end: 58, words: c.words.map((w, i) => ({ ...w, s: Math.round(i * 7), e: Math.round(i * 7 + 7) })) })) })) };
  const { selectComposition, renderMedia } = await renderer();
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: 'Faisca', inputProps: props });
  await renderMedia({ composition, serveUrl: url, inputProps: props, codec: 'h264', crf: 26, muted: true, outputLocation: out, licenseKey: LICENSE });
  return out;
}

// Prévia de aprovação de um formato "story" (personagens + câmera), sem som.
// Usa a mini-história de amostra (animacao/storySample.js) ou `scenes`
// ({ frames?, story, captions? } — mesmo formato). captions: false = sem
// legenda; array de textos (um por cena) = legenda gerada; omitido = a da amostra.
export async function renderStoryPreview({ style = {}, out, width = 1280, height = 720, seconds = 8, scenes, captions } = {}) {
  const { STORY_SCENES } = await import('../animacao/storySample.js');
  const src = Array.isArray(scenes) && scenes.length ? scenes : STORY_SCENES;
  const total = Math.max(30, Math.round(seconds * FPS));
  const weights = src.map((s) => Math.max(1, Number(s.frames) || 1));
  const sum = weights.reduce((a, b) => a + b, 0);
  let used = 0;
  const theme = themeFrom(style);
  const props = {
    fps: FPS,
    width: Math.round(width / 2) * 2,
    height: Math.round(height / 2) * 2,
    theme,
    scenes: src.map((s, i) => {
      const frames = i === src.length - 1 ? total - used : Math.max(15, Math.round((total * weights[i]) / sum));
      used += frames;
      const k = frames / weights[i];
      let caps = [];
      if (Array.isArray(captions)) caps = captions[i] ? captionChunks(captions[i], frames / FPS, null, theme.uppercase ? 4 : 6) : [];
      else if (captions !== false && Array.isArray(s.captions)) caps = s.captions.map((c) => ({ start: Math.round(c.start * k), end: Math.round(c.end * k), words: c.words.map((w) => ({ ...w, s: Math.round(w.s * k), e: Math.round(w.e * k) })) }));
      return { frames, image: null, visual: s.visual || null, captions: caps, story: s.story };
    }),
  };
  const { selectComposition, renderMedia } = await renderer();
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: 'Faisca', inputProps: props });
  await renderMedia({
    composition, serveUrl: url, inputProps: props, codec: 'h264', crf: 23, muted: true,
    concurrency: Math.max(2, os.cpus().length - 1), x264Preset: 'veryfast',
    outputLocation: out, licenseKey: LICENSE,
  });
  return out;
}
