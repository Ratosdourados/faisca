// Métricas visuais entre duas imagens (original × nosso), todas via ffmpeg.
import { spawnSync } from 'node:child_process';

const W = 160;
const H = 100;

function raw(file, w, h, fmt) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', fmt, '-'], { maxBuffer: 1 << 26, windowsHide: true });
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr.toString());
  return r.stdout;
}

function ssim(a, b) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', a, '-i', b, '-lavfi', '[0]scale=480:300,format=gray[x];[1]scale=480:300,format=gray[y];[x][y]ssim', '-f', 'null', '-'], { windowsHide: true });
  const m = r.stderr.toString().match(/All:([\d.]+)/);
  return m ? +m[1] : 0;
}

function stats(buf) {
  const n = buf.length / 3;
  const lum = new Float64Array(n);
  const hist = new Float64Array(16);
  let sat = 0;
  for (let i = 0; i < n; i++) {
    const r = buf[i * 3], g = buf[i * 3 + 1], b = buf[i * 3 + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lum[i] = y;
    hist[Math.min(15, y >> 4)]++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx ? (mx - mn) / mx : 0;
  }
  const mean = lum.reduce((a, v) => a + v, 0) / n;
  const std = Math.sqrt(lum.reduce((a, v) => a + (v - mean) ** 2, 0) / n);
  return { lum, hist: hist.map((v) => v / n), mean, std, sat: sat / n };
}

function corr(x, y) {
  const n = x.length;
  const mx = x.reduce((a, v) => a + v, 0) / n, my = y.reduce((a, v) => a + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

// Perfis de "onde há conteúdo" por linha e por coluna (bordas/contraste local).
function profiles(lum) {
  const rows = new Array(H).fill(0), cols = new Array(W).fill(0);
  for (let y = 1; y < H; y++)
    for (let x = 1; x < W; x++) {
      const i = y * W + x;
      const e = Math.abs(lum[i] - lum[i - 1]) + Math.abs(lum[i] - lum[i - W]);
      rows[y] += e;
      cols[x] += e;
    }
  return { rows, cols };
}

const clamp = (v) => Math.max(0, Math.min(1, v));
const r2 = (v) => Math.round(v * 100);

export async function compareImages(origFile, ourFile) {
  const a = stats(raw(origFile, W, H, 'rgb24'));
  const b = stats(raw(ourFile, W, H, 'rgb24'));
  const palette = a.hist.reduce((s, v, i) => s + Math.min(v, b.hist[i]), 0);
  const tone = clamp(1 - Math.abs(a.mean - b.mean) / 60) * 0.6 + clamp(1 - Math.abs(a.std - b.std) / 50) * 0.4;
  const color = clamp(1 - Math.abs(a.sat - b.sat) / 0.25);
  const pa = profiles(a.lum), pb = profiles(b.lum);
  const layout = clamp((corr(pa.rows, pb.rows) + corr(pa.cols, pb.cols)) / 2 + 0.15);
  const s = ssim(origFile, ourFile);
  const ssimN = clamp((s - 0.3) / 0.45);
  const score = Math.round(100 * (0.3 * palette + 0.15 * tone + 0.15 * color + 0.2 * layout + 0.2 * ssimN));
  return { score, palette: r2(palette), tone: r2(tone), color: r2(color), layout: r2(layout), ssim: +s.toFixed(3) };
}
