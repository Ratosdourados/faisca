// Utilitários para executar ffmpeg/ffprobe e outros processos.
import { spawn } from 'node:child_process';

export function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, ...opts });
    let out = '';
    let err = '';
    p.stdout?.on('data', (d) => (out += d));
    p.stderr?.on('data', (d) => {
      err += d;
      if (err.length > 200000) err = err.slice(-100000);
    });
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${cmd} saiu com código ${code}: ${err.split('\n').slice(-12).join('\n')}`));
    });
  });
}

// "-/opção arquivo" (ler o valor de um arquivo) só existe no ffmpeg 7 ou mais novo.
// No 6 (o da VPS) a forma equivalente é "-filter_complex_script arquivo".
let ffMajor = null;
async function ffmpegMajor() {
  if (ffMajor === null) {
    try { ffMajor = Number((await run('ffmpeg', ['-version'])).out.match(/ffmpeg version n?(\d+)/)?.[1]) || 99; } catch { ffMajor = 99; }
  }
  return ffMajor;
}
export async function ffmpeg(args, opts) {
  if ((await ffmpegMajor()) < 7) args = args.map((a) => (a === '-/filter_complex' ? '-filter_complex_script' : a));
  return run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], opts);
}

export async function duration(file) {
  const { out } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  const d = parseFloat(out);
  if (!Number.isFinite(d)) throw new Error('Não consegui medir a duração de ' + file);
  return d;
}

export async function hasFfmpeg() {
  try {
    await run('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
}
