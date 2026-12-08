// Vídeos de referência: baixa um link (yt-dlp), mede os cortes de câmera
// (detecção de cena do ffmpeg), tira quadros em pares (início e fim de cada
// plano, para a IA perceber o movimento da câmera) e pega a legenda.
// O resultado vai para a IA (ai.analyzeReference).
import fs from 'node:fs';
import path from 'node:path';
import { run, ffmpeg, duration } from './ff.js';

const MAX_SEC = 300; // analisa até os 5 primeiros minutos

export async function hasYtDlp() {
  try { await run('yt-dlp', ['--version']); return true; } catch { return false; }
}

// Baixa vídeo (até 480p, sem áudio), metadados e legendas.
export async function download(url, work) {
  if (!(await hasYtDlp())) throw new Error('Para analisar links eu uso o yt-dlp, que não foi encontrado. Instale com: winget install yt-dlp');
  fs.mkdirSync(work, { recursive: true });
  try {
    await run('yt-dlp', [
      '--no-playlist', '--no-progress', '-f', 'bv*[height<=480][ext=mp4]/bv*[height<=480]/b[height<=480]/b',
      '--download-sections', `*0-${MAX_SEC}`,
      '--write-info-json', '--write-subs', '--write-auto-subs', '--sub-langs', 'pt.*,en.*,es.*,-live_chat', '--sub-format', 'vtt',
      '-o', path.join(work, 'v.%(ext)s'), url,
    ], { cwd: work });
  } catch (e) {
    const m = String(e.message);
    if (/private|sign in|login|members/i.test(m)) throw new Error('Esse vídeo é privado ou pede login; não consigo baixar.');
    if (/unsupported url|not a valid url/i.test(m)) throw new Error('Link não reconhecido. Use links do YouTube, TikTok, Instagram ou Facebook.');
    throw new Error('Não consegui baixar o vídeo: ' + m.split('\n').filter(Boolean).slice(-2).join(' '));
  }
  const files = fs.readdirSync(work);
  const video = files.find((f) => /^v\.(mp4|webm|mkv|mov)$/i.test(f));
  if (!video) throw new Error('O download terminou sem arquivo de vídeo.');
  let info = {};
  try { info = JSON.parse(fs.readFileSync(path.join(work, 'v.info.json'), 'utf8')); } catch {}
  const subFile = files.filter((f) => f.endsWith('.vtt')).sort((a, b) => score(b) - score(a))[0];
  return {
    file: path.join(work, video),
    meta: {
      url, title: info.title || '', channel: info.channel || info.uploader || '', duration: info.duration || null,
      views: info.view_count ?? null, language: info.language || null, platform: info.extractor_key || '',
      thumbnail: info.thumbnail || null, width: info.width || null, height: info.height || null,
    },
    transcript: subFile ? vttToText(fs.readFileSync(path.join(work, subFile), 'utf8')) : '',
  };
}
const score = (f) => (/\.pt/.test(f) ? 3 : /\.en/.test(f) ? 2 : 1) + (/orig/.test(f) ? 1 : 0);

// VTT → texto corrido sem repetições (as legendas automáticas repetem linhas).
export function vttToText(vtt) {
  const out = [];
  for (const raw of vtt.split(/\r?\n/)) {
    const l = raw.replace(/<[^>]+>/g, '').trim();
    if (!l || l === 'WEBVTT' || /^(Kind|Language):/.test(l) || /-->/.test(l) || /^\d+$/.test(l)) continue;
    if (out[out.length - 1] !== l) out.push(l);
  }
  return out.join(' ').replace(/\s+/g, ' ').slice(0, 12000);
}

// Cortes de câmera: tempos (s) em que a imagem muda de plano.
export async function detectCuts(file, threshold = 0.3) {
  const { err } = await run('ffmpeg', ['-hide_banner', '-i', file, '-vf', `select='gt(scene,${threshold})',showinfo`, '-an', '-f', 'null', '-']);
  return [...err.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]).filter((t, i, a) => i === 0 || t - a[i - 1] > 0.25);
}

// Planos = intervalos entre cortes. Escolhe até `n` planos espalhados pelo vídeo
// e tira 2 quadros de cada (início e fim), para a IA ver o movimento.
export async function shotFrames(file, cuts, total, work, n = 8) {
  const bounds = [0, ...cuts, total];
  const shots = [];
  for (let i = 0; i < bounds.length - 1; i++) if (bounds[i + 1] - bounds[i] > 0.6) shots.push([bounds[i], bounds[i + 1]]);
  const pick = shots.length <= n ? shots : Array.from({ length: n }, (_, k) => shots[Math.floor((k * shots.length) / n)]);
  const frames = [];
  for (let k = 0; k < pick.length; k++) {
    const [a, b] = pick[k];
    for (const [tag, t] of [['a', a + Math.min(0.25, (b - a) / 4)], ['b', b - Math.min(0.25, (b - a) / 4)]]) {
      const f = path.join(work, `s${k}${tag}.jpg`);
      await ffmpeg(['-ss', t.toFixed(2), '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '5', f]).catch(() => {});
      if (fs.existsSync(f)) frames.push({ file: f, shot: k + 1, at: +t.toFixed(2), part: tag === 'a' ? 'início' : 'fim', shotLen: +(b - a).toFixed(2) });
    }
  }
  return frames;
}

// Tudo junto: devolve { meta, transcript, rhythm, frames[] } (quadros em base64).
export async function collect(url, work, { frames = 8 } = {}) {
  const d = await download(url, work);
  const total = Math.min(MAX_SEC, await duration(d.file));
  const cuts = await detectCuts(d.file);
  const lens = [0, ...cuts, total].map((t, i, a) => (i ? t - a[i - 1] : null)).filter((x) => x > 0.2);
  const avg = lens.length ? lens.reduce((x, y) => x + y, 0) / lens.length : total;
  const fr = await shotFrames(d.file, cuts, total, work, frames);
  return {
    meta: d.meta,
    transcript: d.transcript,
    rhythm: {
      analyzedSec: Math.round(total),
      cuts: cuts.length,
      cutsPerMinute: +((cuts.length / total) * 60).toFixed(1),
      avgShotSec: +avg.toFixed(2),
      shortestShotSec: lens.length ? +Math.min(...lens).toFixed(2) : null,
      longestShotSec: lens.length ? +Math.max(...lens).toFixed(2) : null,
    },
    frames: fr.map((f) => ({ ...f, data: fs.readFileSync(f.file).toString('base64') })),
  };
}
