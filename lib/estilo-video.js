// Produção de um vídeo num dos 12 estilos de animação (lib/estilos.js).
//   vozes por personagem → linha do tempo → trilha (lib/trilha.py)
//   → a IA escreve a animação (anim.html) → confere se abre e desenha
//   → grava quadro a quadro no Edge → MP4 com a trilha → thumbnail.
import { PYTHON, browserLaunch } from './plataforma.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as store from './store.js';
import * as ai from './ai.js';
import * as tts from './tts.js';
import { ffmpeg, run, duration } from './ff.js';
import { getAnim, guideOf } from './estilos.js';

export const FPS = 30;
const INTRO = 1.2, OUTRO = 2.8;

// Vozes do edge-tts por tipo de personagem e idioma: [voz, velocidade (-10..10), tom em Hz].
const VOICE_SETS = {
  pt: { grave: ['pt-BR-AntonioNeural', -1, -6], media: ['pt-BR-AntonioNeural', 0, 4], aguda: ['pt-BR-FranciscaNeural', 0, 0], crianca: ['pt-BR-FranciscaNeural', 0.4, 38] },
  en: { grave: ['en-US-GuyNeural', -1, -6], media: ['en-US-AndrewMultilingualNeural', 0, 0], aguda: ['en-US-AriaNeural', 0, 0], crianca: ['en-US-AriaNeural', 0.4, 35] },
  es: { grave: ['es-ES-AlvaroNeural', -1, -6], media: ['es-MX-JorgeNeural', 0, 0], aguda: ['es-MX-DaliaNeural', 0, 0], crianca: ['es-MX-DaliaNeural', 0.4, 35] },
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');

function voiceOf(scene, pkg, molde, story) {
  const who = norm(scene.speaker);
  if (!who || who === 'narrador') return { voice: molde.voice, rate: Number(molde.voiceRate) || 0, pitch: 0 };
  // personagem fixo do canal (aba Personagens) com voz própria
  const fixed = story?.cast?.find((c) => norm(c.name) === who);
  const ch = fixed && store.get('characters', fixed.id);
  if (ch?.voice) return { voice: ch.voice, rate: Number(ch.voiceRate) || 0, pitch: 0 };
  const c = (pkg.characters || []).find((x) => norm(x.name) === who);
  const set = VOICE_SETS[String(molde.languageCode || 'pt').slice(0, 2)] || VOICE_SETS.pt;
  const [v, rate, pitch] = set[c?.voice] || set.media;
  return { voice: `edge:${v}`, rate, pitch };
}

// Liga cada palavra da fala ao tempo dela (edge-tts); sem tempos, distribui pelo tamanho.
function wordTimes(text, wordsFile, total) {
  const tokens = String(text).split(/\s+/).filter(Boolean);
  let times = null;
  try {
    const w = JSON.parse(fs.readFileSync(wordsFile, 'utf8'));
    const spoken = tokens.filter((t) => norm(t));
    if (w.length === spoken.length) {
      let k = 0;
      times = tokens.map((t) => (norm(t) ? [w[k].s, w[k++].e] : null));
      for (let i = 0; i < times.length; i++) if (!times[i]) times[i] = times[i - 1] || times[i + 1] || [0, 0.1];
    }
  } catch {}
  if (!times) {
    const usable = Math.max(0.5, total - 0.4);
    const wt = tokens.map((t) => t.length + 2 + (/[.!?]$/.test(t) ? 5 : /[,;:]$/.test(t) ? 2 : 0));
    const sum = wt.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    times = wt.map((x) => { const s = (acc / sum) * usable; acc += x; return [s, (acc / sum) * usable]; });
  }
  return tokens.map((t, i) => [t, times[i][0], times[i][1]]);
}

// ---------- Navegador (Edge) que abre e grava a animação ----------
export async function openPage(file, width, height) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch(browserLaunch());
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`Erro de JavaScript: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`Console: ${m.text()}`.slice(0, 400)); });
  await page.goto(pathToFileURL(file).href + '?t=0', { waitUntil: 'load', timeout: 120000 }).catch((e) => errors.push(`Não abriu: ${e.message}`));
  const ok = await page.waitForFunction(() => window.READY === true && typeof window.renderAt === 'function', null, { timeout: 120000 }).then(() => true, () => false);
  if (!ok) errors.push('window.READY não ficou true (ou window.renderAt não existe) em 2 minutos.');
  return { browser, page, errors, ok };
}

// Legendas e título por cima da animação (iguais em todos os estilos).
function overlay(style) {
  return `<style>
#faisca-cap{position:fixed;left:6%;right:6%;top:70%;text-align:center;font:900 calc(var(--w)*0.072px)/1.15 "Segoe UI",Arial,sans-serif;color:#fff;
  -webkit-text-stroke:calc(var(--w)*0.006px) #000;paint-order:stroke fill;text-shadow:0 calc(var(--w)*0.006px) calc(var(--w)*0.014px) rgba(0,0,0,.6);z-index:50;pointer-events:none}
#faisca-cap b{color:${style?.accentColor || '#ffd60a'}}
#faisca-title{position:fixed;left:6%;right:6%;top:8%;text-align:center;font:900 calc(var(--w)*0.1px)/1.05 "Segoe UI",Arial,sans-serif;color:#fff;
  -webkit-text-stroke:calc(var(--w)*0.008px) #000;paint-order:stroke fill;text-transform:uppercase;z-index:51;display:none}
</style>
<div id="faisca-cap"></div><div id="faisca-title"></div>
<script>
(function(){
  var F = window.FAISCA, cap = document.getElementById('faisca-cap'), ttl = document.getElementById('faisca-title');
  document.documentElement.style.setProperty('--w', F.width);
  var esc = function(s){ return String(s).replace(/[&<>]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c]; }); };
  function caption(t){
    var sc = null;
    for (var i = 0; i < F.scenes.length; i++) { var s = F.scenes[i]; if (t >= s.start - 0.05 && t <= s.end) { sc = s; break; } }
    if (!sc || !sc.words.length) { cap.innerHTML = ''; return; }
    var k = 0; for (var j = 0; j < sc.words.length; j++) if (sc.words[j][1] <= t) k = j;
    var per = 3, a = Math.floor(k / per) * per, out = [];
    for (var m = a; m < Math.min(sc.words.length, a + per); m++) out.push(m === k ? '<b>' + esc(sc.words[m][0]) + '</b>' : esc(sc.words[m][0]));
    cap.innerHTML = out.join(' ');
  }
  window.__faiscaFrame = function(t, title){
    window.renderAt(t);
    caption(t);
    ttl.style.display = title ? 'block' : 'none';
    if (title) { ttl.textContent = title; cap.innerHTML = ''; }
  };
  if (!/[?&]t=/.test(location.search)) {
    var t0 = performance.now();
    (function tick(now){ if (window.READY) caption(((now - t0) / 1000) % F.loop); requestAnimationFrame(tick); })(t0);
  }
})();
</script>`;
}

function buildPage(html, data, style) {
  const inject = `<script>window.FAISCA = ${JSON.stringify(data).replace(/</g, '\\u003c')};</script>`;
  let out = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + '\n' + inject) : inject + html;
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, overlay(style) + '\n</body>') : out + overlay(style);
  return out;
}

// Abre a animação e confere: carrega, desenha sem erro e o quadro não fica vazio/parado.
async function check(file, data) {
  const { browser, page, errors, ok } = await openPage(file, data.width, data.height);
  try {
    if (ok) {
      const stage = page.locator('#stage');
      if (!(await stage.count())) errors.push('Não existe <div id="stage">.');
      const sizes = [];
      for (const f of [0.02, 0.2, 0.45, 0.7, 0.97]) {
        const t = +(data.loop * f).toFixed(2);
        const r = await page.evaluate((tt) => { try { window.__faiscaFrame(tt); return null; } catch (e) { return String(e && e.stack || e); } }, t);
        if (r) { errors.push(`renderAt(${t}) falhou: ${r.slice(0, 400)}`); continue; }
        const shot = await page.screenshot({ type: 'jpeg', quality: 60 });
        sizes.push(shot.length);
      }
      const px = data.width * data.height;
      if (sizes.length && Math.max(...sizes) < px * 0.006) errors.push('Os quadros estão praticamente vazios (tela de uma cor só): a cena não está sendo desenhada.');
      if (sizes.length > 2 && new Set(sizes).size === 1) errors.push('Todos os quadros são iguais: renderAt(t) não muda a imagem com o tempo.');
    }
  } finally {
    await browser.close();
  }
  return [...new Set(errors)].slice(0, 15);
}

export async function produceEstilo({ p, molde, style, story, dir, format, set, stage, phase = () => {} }) {
  const anim = getAnim(style.anim);
  if (!anim) throw new Error('Estilo de animação desconhecido.');
  const [width, height] = format.split('x').map((n) => Math.round(Number(n) / 2) * 2);
  const pkg = p.pkg;
  const scenes = pkg.scenes;

  // 1) Vozes (uma por fala, com a voz do personagem)
  stage('narração', 0, 'Gerando as vozes dos personagens…');
  for (let i = 0; i < scenes.length; i++) {
    const wav = path.join(dir, `voice_${i}.wav`);
    if (!fs.existsSync(wav)) {
      const v = voiceOf(scenes[i], pkg, molde, story);
      await tts.synth(v.voice, scenes[i].narration, wav, v.rate, v.pitch);
    }
    scenes[i].audio = wav;
    scenes[i].duration = await duration(wav);
    set({ stageProgress: Math.round((100 * (i + 1)) / scenes.length) });
  }

  // 2) Linha do tempo + trilha
  let t = INTRO;
  const timeline = scenes.map((s, i) => {
    if (i && norm(scenes[i - 1].setting) !== norm(s.setting)) t += 0.5;
    const start = +t.toFixed(3);
    const words = wordTimes(s.narration, s.audio.replace(/\.wav$/, '.words.json'), s.duration).map(([w, a, b]) => [w, +(start + a).toFixed(3), +(start + b).toFixed(3)]);
    t = start + s.duration + 0.15;
    return { start, end: +(start + s.duration).toFixed(3), speaker: s.speaker || 'narrador', setting: s.setting || '', action: s.action || '', text: s.narration, words };
  });
  const loop = +(t + OUTRO).toFixed(3);
  const data = {
    width, height, loop, title: pkg.title,
    characters: (pkg.characters || []).map((c) => ({ name: c.name, look: c.look })),
    settings: (pkg.settings || []).map((s) => ({ name: s.name, look: s.look })),
    scenes: timeline,
  };
  fs.writeFileSync(path.join(dir, 'trilha.json'), JSON.stringify({ loop, mood: pkg.mood || 'calmo', clips: timeline.map((s, i) => ({ file: scenes[i].audio, at: s.start })), out: path.join(dir, 'mix.wav') }), 'utf8');
  set({ stageProgress: 100 }, 'Compondo a música de fundo e mixando com as vozes…');
  await run(PYTHON, [path.join(store.ROOT, 'lib', 'trilha.py'), path.join(dir, 'trilha.json')]);

  // 3) A animação (HTML), escrita pela IA no estilo
  const htmlFile = path.join(dir, 'anim.html');
  const pageFile = path.join(dir, 'anim.page.html');
  const { guide, example, exampleIsSameStyle } = guideOf(anim);
  if (p.animSlug && p.animSlug !== anim.slug) fs.rmSync(htmlFile, { force: true }); // trocou de estilo
  if (!fs.existsSync(htmlFile)) {
    stage('edição', 0, `Escrevendo a animação no estilo ${anim.name} (a IA leva alguns minutos)…`);
    phase('escrita');
    let shown = 0;
    const onProgress = ({ chars, restarts }) => {
      const pct = Math.min(9, Math.floor(chars / 6000));
      if (Date.now() - shown < 3000) return;
      shown = Date.now();
      set({ stageProgress: pct, aiChars: chars, aiRestarts: restarts });
    };
    const previous = p.animFeedback && fs.existsSync(htmlFile + '.old') ? fs.readFileSync(htmlFile + '.old', 'utf8') : null;
    const r = await ai.writeAnimationHtml({ anim, guide, example, exampleIsSameStyle, data, feedback: p.animFeedback || '', previous, formatGuide: story?.animationGuide || '', onProgress });
    fs.writeFileSync(htmlFile, r.html, 'utf8');
    set({ animFeedback: null, animSlug: anim.slug, stageProgress: 10, aiChars: null }, `Animação escrita: ${r.notes || ''}`);
  }
  phase('conferência');
  for (let attempt = 0; ; attempt++) {
    fs.writeFileSync(pageFile, buildPage(fs.readFileSync(htmlFile, 'utf8'), data, style), 'utf8');
    set({ stageProgress: 12 }, 'Abrindo a animação para conferir…');
    const problems = await check(pageFile, data);
    if (!problems.length) break;
    if (attempt >= 2) throw new Error(`A animação não ficou gravável: ${problems.slice(0, 3).join(' | ')}`);
    set({}, `A animação tem ${problems.length} problema(s); pedindo à IA para consertar (tentativa ${attempt + 1})…`);
    const r = await ai.fixAnimationHtml({ anim, html: fs.readFileSync(htmlFile, 'utf8'), problems });
    fs.writeFileSync(htmlFile, r.html, 'utf8');
  }

  // 4) Grava quadro a quadro
  const frames = path.join(dir, 'frames');
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames, { recursive: true });
  const n = Math.round(loop * FPS);
  phase('gravação');
  set({ stageProgress: 15 }, `Gravando ${n} quadros (${width}x${height})…`);
  const { browser, page, errors, ok } = await openPage(pageFile, width, height);
  try {
    if (!ok) throw new Error(errors[0] || 'A animação não carregou.');
    const clip = { x: 0, y: 0, width, height };
    let last = -1;
    for (let i = 0; i < n; i++) {
      await page.evaluate((tt) => window.__faiscaFrame(tt), i / FPS);
      fs.writeFileSync(path.join(frames, String(i).padStart(5, '0') + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 92, clip }));
      const pct = 15 + Math.floor((80 * (i + 1)) / n);
      if (pct !== last) { last = pct; set({ stageProgress: pct }); }
    }
    // 5) Thumbnail: a cena mais forte, com o texto da thumb
    if (p.makeThumb !== false) {
      const k = Math.min(timeline.length - 1, Math.max(0, Number(pkg.thumbnailScene) || 0));
      const ts = (timeline[k].start + timeline[k].end) / 2;
      await page.evaluate(([tt, title]) => window.__faiscaFrame(tt, title), [ts, pkg.thumbnailText || pkg.title]);
      fs.writeFileSync(path.join(dir, 'thumb_full.jpg'), await page.screenshot({ type: 'jpeg', quality: 92, clip }));
    }
  } finally {
    await browser.close();
  }
  phase('junção');
  set({ stageProgress: 96 }, 'Juntando imagem e som…');
  await ffmpeg(['-framerate', String(FPS), '-i', path.join(frames, '%05d.jpg'), '-i', path.join(dir, 'mix.wav'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-preset', 'medium',
    '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', path.join(dir, 'video.mp4')]);
  if (fs.existsSync(path.join(dir, 'thumb_full.jpg'))) {
    await ffmpeg(['-i', path.join(dir, 'thumb_full.jpg'), '-vf', "scale='min(1280,iw)':-2", '-q:v', '3', path.join(dir, 'thumbnail.jpg')]);
    fs.rmSync(path.join(dir, 'thumb_full.jpg'), { force: true });
  }
  fs.rmSync(frames, { recursive: true, force: true });
}
