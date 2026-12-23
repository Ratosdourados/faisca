// Prévias (jpg + mp4 de 3 s) dos formatos com vídeos reais: public/estilos-youtube/video-*.
import fs from 'node:fs';
import path from 'node:path';
import { YOUTUBE_STYLES } from '../lib/estilos-youtube.js';
import { fetchVideo } from '../lib/stock.js';
import { renderStylePreview } from '../lib/render.js';
import { ffmpeg } from '../lib/ff.js';
import { ROOT, DATA_DIR } from '../lib/store.js';

const Q = { 'video-reflexao': 'man prayer', 'video-impacto': 'city night traffic', 'video-documentario': 'desert dunes', 'video-cinema': 'foggy forest', 'video-noir': 'rain street night', 'video-adesivo': 'cooking kitchen' };
const OUT = path.join(ROOT, 'public', 'estilos-youtube');
const work = path.join(DATA_DIR, 'previas-videos');
fs.mkdirSync(work, { recursive: true });
const wav = path.join(work, 's.wav');
await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '3', wav]);
const list = YOUTUBE_STYLES.filter((s) => s.media);
await Promise.all([0, 1, 2].map(async (w) => {
  for (let i = w; i < list.length; i += 3) {
    const s = list[i], t = Date.now();
    const dir = path.join(work, s.id);
    fs.mkdirSync(dir, { recursive: true });
    const clip = await fetchVideo(Q[s.id], path.join(dir, 'clip.mp4'), 'landscape', 4);
    if (!clip) { console.log(s.id, 'SEM VÍDEO'); continue; }
    const mp4 = await renderStylePreview({ dir, style: s, silentWav: wav, media: [{ type: 'video', file: clip }], format: '640x360' });
    await ffmpeg(['-i', mp4, '-an', '-c:v', 'copy', '-movflags', '+faststart', path.join(OUT, s.id + '.mp4')]);
    await ffmpeg(['-ss', '1.5', '-i', mp4, '-frames:v', '1', '-q:v', '4', path.join(OUT, s.id + '.jpg')]);
    console.log(s.id, 'ok', Math.round((Date.now() - t) / 1000) + 's', (fs.statSync(clip).size / 1e6).toFixed(1) + 'MB');
  }
}));
process.exit(0);
