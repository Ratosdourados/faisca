// Imagens de fundo de bancos gratuitos: Pexels e/ou Pixabay (cada um com a sua
// chave). Usa o Pexels se houver chave; se não achar nada (ou não houver), o
// Pixabay. Sem nenhuma chave → null (o estilo cai no degradê).
import fs from 'node:fs';
import * as store from './store.js';

const usedIds = new Set();
// O Pixabay pede que as buscas fiquem guardadas por 24 h (e ajuda no limite de 100/min).
const cache = new Map();
const DAY = 24 * 60 * 60 * 1000;

async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < DAY) return hit.list;
  const list = await fn();
  if (list) cache.set(key, { at: Date.now(), list });
  if (cache.size > 2000) cache.clear();
  return list;
}

async function searchPexels(key, query, orientation) {
  return cached(`pexels|${query}|${orientation}`, async () => {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&orientation=${orientation}`;
    const r = await fetch(url, { headers: { Authorization: key } });
    if (!r.ok) return null;
    const j = await r.json();
    return (j.photos || []).map((p) => ({ id: `pexels:${p.id}`, url: p.src.large2x || p.src.original }));
  });
}

async function searchPixabay(key, query, orientation) {
  const o = orientation === 'portrait' ? 'vertical' : 'horizontal';
  return cached(`pixabay|${query}|${o}`, async () => {
    const q = encodeURIComponent(String(query).slice(0, 100));
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${q}&image_type=photo&orientation=${o}&safesearch=true&order=popular&min_width=1280&per_page=20`;
    const r = await fetch(url);
    if (!r.ok) return null;
    const j = await r.json();
    // fullHDURL só vem em contas com acesso completo; a normal tem a de 1280 px.
    // as que têm a ver com a busca primeiro (o resto segue na ordem do Pixabay)
    return (j.hits || []).map((p) => ({ id: `pixabay:${p.id}`, url: p.fullHDURL || p.largeImageURL, fit: coverage(String(p.tags || '').toLowerCase(), query) })).sort((a, b) => b.fit - a.fit);
  });
}

async function searchPexelsVideos(key, query, orientation) {
  return cached(`pexels-v|${query}|${orientation}`, async () => {
    const r = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=15&orientation=${orientation}`, { headers: { Authorization: key } });
    if (!r.ok) return null;
    const j = await r.json();
    return (j.videos || []).map((v) => ({ id: `pexels-v:${v.id}`, sec: v.duration, files: (v.video_files || []).filter((f) => f.file_type === 'video/mp4').map((f) => ({ url: f.link, w: f.width, h: f.height, size: f.size || 0 })) }));
  });
}
async function searchPixabayVideos(key, query) {
  return cached(`pixabay-v|${query}`, async () => {
    const r = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(String(query).slice(0, 100))}&video_type=film&safesearch=true&order=popular&per_page=30`);
    if (!r.ok) return null;
    const j = await r.json();
    return (j.hits || []).map((v) => ({ id: `pixabay-v:${v.id}`, sec: v.duration, tags: String(v.tags || '').toLowerCase(), files: Object.values(v.videos || {}).filter((f) => f.url).map((f) => ({ url: f.url, w: f.width, h: f.height, size: f.size || 0 })) }));
  });
}
// A menor versão que ainda tem 1080 de lado curto (ou a maior que houver), sem passar de 60 MB.
function bestFile(files) {
  const ok = files.filter((f) => f.size < 60e6).sort((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h));
  return ok.find((f) => Math.min(f.w, f.h) >= 1080) || ok[ok.length - 1] || null;
}

// Quanto da busca aparece nas etiquetas do vídeo (0 a 1). O Pixabay devolve muita coisa
// que não tem a ver ("praying" traz louva-a-deus). Sem etiquetas (Pexels) → 1.
const stem = (w) => w.toLowerCase().replace(/(ing|ers?|ed|es|s|e)$/, '');
function coverage(tags, query) {
  if (!tags) return 1;
  if (/\bmantis\b/.test(tags) && !/mantis/i.test(query)) return 0;
  const words = query.split(/\s+/).map(stem).filter((w) => w.length > 1);
  const have = tags.split(/[^a-z]+/).map(stem);
  return words.length ? words.filter((w) => have.some((h) => h === w)).length / words.length : 1;
}

// Vídeo de fundo (sem som) para um trecho de `minSec` segundos. Se a busca não achar
// nada, tenta com menos palavras. null = não há vídeo (quem chama usa uma foto).
export async function fetchVideo(query, outPath, orientation = 'landscape', minSec = 5) {
  const { pexelsKey, pixabayKey } = store.config();
  if (!query) return null;
  const words = String(query).trim().split(/\s+/);
  const queries = [...new Set([words.join(' '), words.slice(0, 2).join(' '), words[words.length - 1]])];
  for (const q of queries) {
    for (const [key, search] of [[pexelsKey, searchPexelsVideos], [pixabayKey, searchPixabayVideos]]) {
      if (!key) continue;
      try {
        const list = ((await search(key, q, orientation)) || []).filter((v) => !usedIds.has(v.id) && bestFile(v.files) && coverage(v.tags, q) >= 0.5);
        const upright = (v) => { const f = bestFile(v.files); return f.h > f.w; };
        const score = (v, i) => (v.sec >= minSec ? 0 : 8) + (upright(v) === (orientation === 'portrait') ? 0 : 6) + (1 - coverage(v.tags, q)) * 40 + i * 0.4;
        const pick = list.map((v, i) => [score(v, i), v]).sort((a, b) => a[0] - b[0])[0]?.[1];
        if (!pick) continue;
        const r = await fetch(bestFile(pick.files).url);
        if (!r.ok) continue;
        fs.writeFileSync(outPath, Buffer.from(await r.arrayBuffer()));
        usedIds.add(pick.id);
        return outPath;
      } catch {}
    }
  }
  return null;
}

// Testa uma chave do Pixabay (botão em Configurações).
export async function testPixabay(key) {
  const r = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=forest&image_type=photo&per_page=3`);
  if (r.ok) return { ok: true, total: (await r.json()).totalHits };
  return { ok: false, error: r.status === 400 || r.status === 401 ? 'Chave do Pixabay inválida.' : `Pixabay respondeu ${r.status}: ${(await r.text()).slice(0, 120)}` };
}

export async function fetchImage(query, outPath, orientation = 'landscape') {
  const { pexelsKey, pixabayKey } = store.config();
  if (!query || (!pexelsKey && !pixabayKey)) return null;
  for (const [key, search] of [[pexelsKey, searchPexels], [pixabayKey, searchPixabay]]) {
    if (!key) continue;
    try {
      const photos = await search(key, query, orientation);
      if (!photos?.length) continue;
      // Evita repetir a mesma foto em cenas seguidas.
      const pick = photos.find((p) => !usedIds.has(p.id)) || photos[Math.floor(Math.random() * photos.length)];
      usedIds.add(pick.id);
      if (usedIds.size > 500) usedIds.clear();
      const img = await fetch(pick.url);
      if (!img.ok) continue;
      fs.writeFileSync(outPath, Buffer.from(await img.arrayBuffer()));
      return outPath;
    } catch {}
  }
  return null;
}
