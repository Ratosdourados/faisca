// Imagens de fundo via Pexels (gratuito com chave). Sem chave → null.
import fs from 'node:fs';
import * as store from './store.js';

const usedIds = new Set();

export async function fetchImage(query, outPath, orientation = 'landscape') {
  const key = store.config().pexelsKey;
  if (!key || !query) return null;
  try {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&orientation=${orientation}`;
    const r = await fetch(url, { headers: { Authorization: key } });
    if (!r.ok) return null;
    const j = await r.json();
    const photos = j.photos || [];
    if (!photos.length) return null;
    // Evita repetir a mesma foto em cenas seguidas.
    const pick = photos.find((p) => !usedIds.has(p.id)) || photos[Math.floor(Math.random() * photos.length)];
    usedIds.add(pick.id);
    if (usedIds.size > 500) usedIds.clear();
    const img = await fetch(pick.src.large2x || pick.src.original);
    if (!img.ok) return null;
    fs.writeFileSync(outPath, Buffer.from(await img.arrayBuffer()));
    return outPath;
  } catch {
    return null;
  }
}
