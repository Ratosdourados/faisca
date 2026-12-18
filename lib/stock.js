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
    return (j.hits || []).map((p) => ({ id: `pixabay:${p.id}`, url: p.fullHDURL || p.largeImageURL }));
  });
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
