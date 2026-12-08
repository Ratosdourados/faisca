// Onde cada formato pode ser postado. Vídeo longo é horizontal (16:9);
// Shorts, Reels e TikTok são verticais (9:16, 1080×1920).
// maxSec = duração máxima que usamos para aquela plataforma.
export const PLATFORMS = {
  youtube: { label: 'YouTube', kind: 'long', w: 1920, h: 1080, maxSec: 30 * 60, auto: true, account: 'channel' },
  shorts: { label: 'YouTube Shorts', kind: 'vertical', w: 1080, h: 1920, maxSec: 180, auto: true, account: 'channel' },
  instagram: { label: 'Instagram Reels', kind: 'vertical', w: 1080, h: 1920, maxSec: 180, auto: false, account: 'profile' },
  facebook: { label: 'Facebook Reels', kind: 'vertical', w: 1080, h: 1920, maxSec: 90, auto: false, account: 'profile' },
  tiktok: { label: 'TikTok', kind: 'vertical', w: 1080, h: 1920, maxSec: 600, auto: false, account: 'profile' },
};
export const PROFILE_PLATFORMS = ['instagram', 'facebook', 'tiktok'];

export function cleanPlatforms(list, kind) {
  const arr = Array.isArray(list) ? list : String(list || '').split(',');
  const out = [...new Set(arr.map(String).filter((p) => PLATFORMS[p] && PLATFORMS[p].kind === kind))];
  return out.length ? out : [kind === 'long' ? 'youtube' : 'shorts'];
}

// Duração máxima (min) que cabe em todas as plataformas escolhidas.
export function maxMinutes(platforms) {
  const secs = platforms.map((p) => PLATFORMS[p]?.maxSec || 1800);
  return Math.min(...secs) / 60;
}
