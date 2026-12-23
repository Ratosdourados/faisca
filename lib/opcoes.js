// 3 opções de título e 3 de thumbnail para cada vídeo, modeladas no vídeo de
// referência (o link que o dono mandou). A IA olha a capa e o título da referência,
// escreve as ideias e monta as capas em HTML com as nossas fotos; o navegador fotografa.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as store from './store.js';
import * as ai from './ai.js';
import * as yt from './youtube.js';
import { run, ffmpeg } from './ff.js';
import { fetchImage } from './stock.js';
import { browserLaunch } from './plataforma.js';
import { openPage } from './estilo-video.js';

const URL_RE = /https?:\/\/[^\s<>"')\]]+/;
export const cleanUrl = (s) => String(s || '').match(URL_RE)?.[0]?.replace(/[.,;*]+$/, '') || null;

// Título, canal e capa de um link. A capa vai para `thumbOut` (jpg).
async function lookup(url, thumbOut) {
  const id = yt.extractVideoIds(url)[0];
  const save = async (u) => {
    const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return false;
    const raw = thumbOut + '.raw';
    fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
    try { await ffmpeg(['-i', raw, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', thumbOut]); return true; } catch { return false; } finally { fs.rmSync(raw, { force: true }); }
  };
  if (id) {
    const out = { url: `https://www.youtube.com/watch?v=${id}`, videoId: id, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(out.url), { signal: AbortSignal.timeout(20000) });
      if (r.ok) { const j = await r.json(); out.title = j.title; out.channelTitle = j.author_name; }
    } catch {}
    for (const n of ['maxresdefault', 'hqdefault']) if (await save(`https://i.ytimg.com/vi/${id}/${n}.jpg`).catch(() => false)) break;
    return out;
  }
  // Instagram, TikTok, Facebook: pelo yt-dlp
  const { out } = await run('yt-dlp', ['--skip-download', '--no-playlist', '--no-warnings', '--dump-json', url], { timeout: 60000 });
  const j = JSON.parse(out.split('\n')[0]);
  if (j.thumbnail) await save(j.thumbnail).catch(() => false);
  // No Instagram o "título" é só "Video by fulano"; o que vale é a 1ª linha da legenda.
  const line = String(j.description || '').split('\n').map((s) => s.trim()).find(Boolean);
  return { url, title: (/^video by /i.test(j.title || '') && line ? line : j.title || line || '').slice(0, 160), channelTitle: j.channel || j.uploader || '' };
}

// A referência deste vídeo: a escolhida ao criar, um link dentro do prompt, ou a do formato.
// Preenche título/canal e guarda a capa em ref_thumb.jpg. Sem referência → null.
export async function resolveRef(p, molde, dir, url = null) {
  const thumb = path.join(dir, 'ref_thumb.jpg');
  const own = p.reference?.url || (p.reference?.videoId ? `https://www.youtube.com/watch?v=${p.reference.videoId}` : null) || cleanUrl(p.brief) || cleanUrl(p.topic);
  const link = cleanUrl(url) || own || molde?.references?.[0]?.url || null;
  if (!link) return null;
  if (!url && p.refInfo?.url === link && fs.existsSync(thumb)) return { ...p.refInfo, thumb };
  fs.rmSync(thumb, { force: true });
  let info = { url: link };
  try { info = { ...info, ...(await lookup(link, thumb)) }; } catch { info.error = 'Não consegui abrir o link da referência.'; }
  if (!info.title && p.reference?.title && !url) info.title = p.reference.title;
  info.url = link;
  info.fromFormat = !url && !own;
  p.refInfo = info;
  if (url || (own && !p.reference)) p.reference = { url: link, title: info.title || link, channelTitle: info.channelTitle || '', thumbnail: info.thumbnail || null };
  else if (own && p.reference && !p.reference.title) Object.assign(p.reference, { title: info.title || link, channelTitle: info.channelTitle || '', thumbnail: p.reference.thumbnail || info.thumbnail || null });
  store.save();
  return { ...info, thumb: fs.existsSync(thumb) ? thumb : null };
}

const spread = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]));

// Fotos que as capas podem usar: quadros limpos da animação, fotos das cenas ou quadros do vídeo.
async function ownImages(p, dir, size) {
  const out = [];
  const page = path.join(dir, 'anim.page.html');
  if (p.pkg?.kind === 'estilo' && fs.existsSync(page)) {
    const [w, h] = size;
    const b = await openPage(page, w, h);
    try {
      const F = b.ok ? await b.page.evaluate(() => window.FAISCA.scenes.map((s) => [(s.start + s.end) / 2, s.action])) : [];
      for (const [i, [t, action]] of spread(F, 6).entries()) {
        await b.page.evaluate((x) => window.__faiscaFrame(x, ' '), t);
        const f = path.join(dir, `opt_img_${i}.jpg`);
        await b.page.screenshot({ path: f, type: 'jpeg', quality: 92 });
        out.push({ file: f, about: `quadro do nosso vídeo: ${String(action).slice(0, 120)}` });
      }
    } finally { await b.browser.close(); }
    if (out.length) return out;
  }
  const photos = fs.readdirSync(dir).filter((f) => /^(img_\d+|m_\d+_\d+)\.jpg$/.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  for (const f of spread(photos, 4)) out.push({ file: path.join(dir, f), about: 'foto usada no nosso vídeo' });
  if (out.length) return out;
  const video = path.join(dir, 'video.mp4');
  if (fs.existsSync(video) && p.durationSec !== 0) {
    const total = p.durationSec || 30;
    for (let i = 0; i < 5; i++) {
      const f = path.join(dir, `opt_img_${i}.jpg`);
      await ffmpeg(['-ss', ((total * (i + 0.5)) / 5).toFixed(2), '-i', video, '-frames:v', '1', '-q:v', '3', f]).catch(() => {});
      if (fs.existsSync(f)) out.push({ file: f, about: 'quadro do nosso vídeo (pode ter legenda gravada)' });
    }
  }
  return out;
}

const b64 = async (file, work) => {
  const f = path.join(work, 'opt_small.jpg');
  await ffmpeg(['-i', file, '-frames:v', '1', '-vf', "scale='min(720,iw)':-2", '-q:v', '5', f]);
  const s = fs.readFileSync(f).toString('base64');
  fs.rmSync(f, { force: true });
  return s;
};

const FONT_FILES = { Anton: 'Anton-Regular', 'Bebas Neue': 'BebasNeue-Regular', Bangers: 'Bangers-Regular', 'Archivo Black': 'ArchivoBlack-Regular' };
const FACES = Object.entries(FONT_FILES).map(([n, f]) => `@font-face{font-family:"${n}";src:url("${pathToFileURL(path.join(store.ROOT, 'fontes', f + '.ttf')).href}")}`).join('');

// Fotografa as capas e mede o que saiu do quadro. A página não tem script nem internet.
async function shoot(htmls, images, W, H, dir) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch(browserLaunch());
  const problems = [];
  try {
    for (const [k, html] of htmls.entries()) {
      const file = path.join(dir, `opt_${k + 1}.html`);
      const body = String(html)
        .replace(/<\/?(script|iframe|object|embed|link|meta|base)\b[^>]*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/IMG(\d)\b/g, (m, n) => (images[n - 1] ? pathToFileURL(images[n - 1].file).href : m));
      fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>${FACES}*{box-sizing:border-box}body{margin:0;background:#000}.capa{position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden}</style>${body}`);
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      const allowed = new Set([pathToFileURL(file).href, ...images.map((i) => pathToFileURL(i.file).href), ...Object.values(FONT_FILES).map((f) => pathToFileURL(path.join(store.ROOT, 'fontes', f + '.ttf')).href)]);
      await page.route('**/*', (r) => (allowed.has(r.request().url()) ? r.continue() : r.abort()));
      await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const bad = await page.evaluate(([w, h]) => {
        const out = [];
        for (const i of document.images) if (!i.naturalWidth) out.push('uma foto não carregou (use IMG1, IMG2… no src)');
        const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let texts = 0;
        for (let n; (n = it.nextNode()); ) {
          if (!n.textContent.trim() || n.parentElement.closest('style')) continue;
          texts++;
          const r = document.createRange(); r.selectNodeContents(n);
          for (const b of r.getClientRects()) if (b.left < 8 || b.top < 4 || b.right > w - 8 || b.bottom > h - 4) { out.push(`o texto "${n.textContent.trim().slice(0, 40)}" sai do quadro (ocupa ${Math.round(b.left)},${Math.round(b.top)} até ${Math.round(b.right)},${Math.round(b.bottom)} de ${w}x${h})`); break; }
        }
        if (!texts) out.push('não há texto na capa');
        return [...new Set(out)];
      }, [W, H]);
      problems.push(...bad.map((b) => `Capa ${k + 1}: ${b}`));
      await page.screenshot({ path: path.join(dir, `opt_thumb_${k + 1}.jpg`), type: 'jpeg', quality: 90 });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return problems;
}

// Gera as opções e já deixa a 1ª de cada escolhida (o dono troca com um clique).
export async function makeOptions({ p, molde, dir, url = null, step = () => {} }) {
  step('Olhando o título e a capa da referência…');
  const ref = await resolveRef(p, molde, dir, url);
  if (url && ref?.error) throw new Error(ref.error + ' Confira o link.');
  const refThumb = ref?.thumb ? await b64(ref.thumb, dir) : null;
  step('Escrevendo 3 títulos no modelo da referência…');
  const ideas = await ai.ideasFromReference({ p, molde, ref, refThumb });
  const titles = ideas.titles.map((t) => t.trim().slice(0, 100)).filter(Boolean).slice(0, 3);
  const stamp = Date.now();
  const options = { at: new Date().toISOString(), ref: ref ? { url: ref.url, title: ref.title || '', thumb: ref.thumb ? `/media/${p.id}/ref_thumb.jpg?v=${stamp}` : null, fromFormat: !!ref.fromFormat } : null, pattern: ideas.pattern, titles, title: 0, thumbs: [], thumb: null };
  if (p.makeThumb !== false && ideas.thumbs.length) {
    step('Montando 3 thumbs no modelo da referência…');
    const vertical = molde?.format === '9:16';
    const [W, H] = vertical ? [1080, 1920] : [1280, 720];
    const concepts = ideas.thumbs.slice(0, 3);
    const images = await ownImages(p, dir, vertical ? [1080, 1920] : [1920, 1080]);
    if (p.pkg?.kind !== 'estilo' && !p.pkg?.scenes?.some((s) => s.story)) {
      for (const [i, t] of concepts.entries()) {
        const f = path.join(dir, `opt_foto_${i}.jpg`);
        if (await fetchImage(t.photoQuery, f, vertical ? 'portrait' : 'landscape')) images.unshift({ file: f, about: `foto de banco para "${t.photoQuery}"` });
      }
    }
    const use = images.slice(0, 8);
    for (const i of use) i.data = await b64(i.file, dir);
    const args = { ideas: concepts, refThumb, images: use, W, H, language: p.lang?.language || molde?.language || 'português do Brasil' };
    let htmls = (await ai.drawThumbs(args)).thumbs.map((t) => t.html).slice(0, 3);
    const problems = await shoot(htmls, use, W, H, dir);
    // A IA olha as capas prontas e melhora (sempre uma vez).
    try {
      step('Revendo e melhorando as 3 thumbs…');
      const shots = [];
      for (let k = 1; k <= htmls.length; k++) shots.push(await b64(path.join(dir, `opt_thumb_${k}.jpg`), dir));
      const fixed = (await ai.drawThumbs({ ...args, problems, previous: htmls, shots })).thumbs.map((t) => t.html).slice(0, 3);
      if (fixed.length === htmls.length) { htmls = fixed; await shoot(htmls, use, W, H, dir); }
    } catch (err) {
      console.error('Revisão das thumbs:', err.message); // ficam as da 1ª versão
      await shoot(htmls, use, W, H, dir);
    }
    options.thumbs = htmls.map((_, k) => ({ file: `/media/${p.id}/opt_thumb_${k + 1}.jpg?v=${stamp}`, idea: concepts[k]?.idea || '' }));
  }
  for (const f of fs.readdirSync(dir)) if (/^opt_(img|foto)_\d+\.jpg$|^opt_\d\.html$/.test(f)) try { fs.rmSync(path.join(dir, f), { force: true }); } catch {}
  p.options = options;
  pick(p, dir, { title: titles.length ? 0 : undefined, thumb: options.thumbs.length ? 0 : undefined });
  return options;
}

export function pick(p, dir, { title, thumb }) {
  const o = p.options;
  if (!o) throw new Error('Este vídeo ainda não tem opções de título e thumb.');
  if (o.titles[title]) {
    o.title = title;
    if (p.pkg) p.pkg.title = o.titles[title];
    p.title = o.titles[title];
  }
  const f = path.join(dir, `opt_thumb_${Number(thumb) + 1}.jpg`);
  if (o.thumbs[thumb] && fs.existsSync(f)) {
    o.thumb = thumb;
    fs.copyFileSync(f, path.join(dir, 'thumbnail.jpg'));
    p.thumb = `/media/${p.id}/thumbnail.jpg`;
    p.thumbAt = Date.now();
  }
  store.save();
}
