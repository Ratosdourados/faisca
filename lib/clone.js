// Vozes clonadas (Chatterbox). Cada voz é um trecho de fala de 8 a 20 s em
// data/vozes/<id>.wav, com o nome em data/vozes/<id>.json. O motor Python
// (lib/voz_clonada.py) fica aberto enquanto há falas para gerar e fecha depois
// de 5 minutos parado, devolvendo a memória (~3 GB).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import * as store from './store.js';
import { ffmpeg } from './ff.js';
import { CLONE_PYTHON } from './plataforma.js';

export const VOZES_DIR = path.join(store.DATA_DIR, 'vozes');
fs.mkdirSync(VOZES_DIR, { recursive: true });
export const available = () => !!CLONE_PYTHON;

export function list() {
  return fs.readdirSync(VOZES_DIR).filter((f) => f.endsWith('.wav')).map((f) => {
    const id = f.slice(0, -4);
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(path.join(VOZES_DIR, id + '.json'), 'utf8')); } catch {}
    return { id, name: meta.name || id, lang: meta.lang || 'pt', createdAt: meta.createdAt || null };
  });
}

const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'voz';

// Recebe um áudio qualquer (base64) e guarda 20 s em WAV mono 24 kHz.
export async function add({ name, audioBase64, lang = 'pt' }) {
  if (!name?.trim()) throw new Error('Dê um nome para a voz.');
  const buf = Buffer.from(String(audioBase64 || '').replace(/^data:[^,]+,/, ''), 'base64');
  if (buf.length < 20000) throw new Error('Envie um áudio de 8 a 20 segundos com a voz falando sozinha.');
  let id = slug(name);
  while (fs.existsSync(path.join(VOZES_DIR, id + '.wav'))) id += '-2';
  const tmp = path.join(VOZES_DIR, id + '.upload');
  fs.writeFileSync(tmp, buf);
  try {
    await ffmpeg(['-i', tmp, '-t', '20', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-18:TP=-2', '-ac', '1', '-ar', '24000', path.join(VOZES_DIR, id + '.wav')]);
  } catch (e) {
    throw new Error('Não consegui ler esse áudio: ' + e.message.slice(0, 200));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  fs.writeFileSync(path.join(VOZES_DIR, id + '.json'), JSON.stringify({ name: name.trim().slice(0, 60), lang, createdAt: Date.now() }));
  return list().find((v) => v.id === id);
}

export function remove(id) {
  for (const ext of ['.wav', '.json']) fs.rmSync(path.join(VOZES_DIR, path.basename(id) + ext), { force: true });
}

// ---------- motor ----------
let proc = null;
let ready = null;
let seq = 0;
const waiting = new Map();
let idle = null;

function start() {
  if (!CLONE_PYTHON) throw new Error('A voz clonada (Chatterbox) não está instalada nesta máquina.');
  proc = spawn(CLONE_PYTHON, [path.join(store.ROOT, 'lib', 'voz_clonada.py')], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  let errTail = '';
  proc.stderr.on('data', (d) => { errTail = (errTail + d).slice(-2000); });
  ready = new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: proc.stdout });
    rl.on('line', (line) => {
      let m;
      try { m = JSON.parse(line); } catch { return; }
      if (m.ready) return resolve();
      const w = waiting.get(m.id);
      if (!w) return;
      waiting.delete(m.id);
      m.ok ? w.resolve() : w.reject(new Error('Voz clonada: ' + m.error));
    });
    proc.on('exit', (code) => {
      const err = new Error(`O motor da voz clonada fechou (código ${code}). ${errTail.split('\n').filter(Boolean).slice(-3).join(' | ')}`);
      reject(err);
      for (const w of waiting.values()) w.reject(err);
      waiting.clear();
      proc = null;
      ready = null;
    });
  });
}

function touch() {
  clearTimeout(idle);
  idle = setTimeout(() => { if (proc && !waiting.size) proc.kill(); }, 5 * 60 * 1000);
}

// Gera `text` com a voz `id` em `out` (WAV).
export async function say(id, text, out, { lang = 'pt', exp = 0.5, cfg = 0.5 } = {}) {
  const ref = path.join(VOZES_DIR, path.basename(id) + '.wav');
  if (!fs.existsSync(ref)) throw new Error(`A voz clonada "${id}" não existe mais. Escolha outra voz.`);
  if (!proc) start();
  clearTimeout(idle);
  await ready;
  const n = ++seq;
  const done = new Promise((resolve, reject) => {
    waiting.set(n, { resolve, reject });
    // sem placa de vídeo uma cena longa pode levar muitos minutos
    setTimeout(() => { if (waiting.has(n)) { waiting.delete(n); reject(new Error('A voz clonada demorou mais de 40 minutos numa cena.')); } }, 40 * 60 * 1000);
  });
  proc.stdin.write(JSON.stringify({ id: n, text, ref, out, lang, exp, cfg }) + '\n');
  try { await done; } finally { touch(); }
  return out;
}
