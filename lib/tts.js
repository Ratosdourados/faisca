// Locução: Windows (offline e grátis), edge-tts (grátis, vozes neurais),
// ElevenLabs e OpenAI (pagos, com chave). Toda saída é normalizada em WAV.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import * as store from './store.js';
import { run, ffmpeg } from './ff.js';
import { IS_WIN, PYTHON } from './plataforma.js';
import * as clone from './clone.js';

const PS_LIST = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + '|' + $_.VoiceInfo.Culture }`;

const EDGE_VOICES = [
  'pt-BR-AntonioNeural', 'pt-BR-FranciscaNeural', 'pt-BR-ThalitaMultilingualNeural',
  'pt-PT-DuarteNeural', 'pt-PT-RaquelNeural',
  'en-US-GuyNeural', 'en-US-AriaNeural', 'en-US-AndrewMultilingualNeural', 'en-US-EmmaMultilingualNeural',
  'es-ES-AlvaroNeural', 'es-MX-JorgeNeural', 'es-MX-DaliaNeural',
];
const OPENAI_VOICES = ['alloy', 'ash', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'];

// ── VoiceStudio (app local, API compatível com a da OpenAI em :3900) ──
// Usa http puro em vez de fetch: no CPU uma fala longa pode passar dos 5 min
// que o fetch do Node espera pelos cabeçalhos.
function vsRequest(method, route, body, timeoutMs) {
  const cfg = store.config();
  const base = (cfg.voicestudioUrl || 'http://127.0.0.1:3900').replace(/\/+$/, '');
  const url = new URL(base + route);
  const data = body ? Buffer.from(JSON.stringify(body)) : null;
  const headers = { Accept: '*/*' };
  if (data) Object.assign(headers, { 'Content-Type': 'application/json', 'Content-Length': data.length });
  if (cfg.voicestudioKey) headers.Authorization = `Bearer ${cfg.voicestudioKey}`;
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode >= 400) {
          let msg = buf.toString('utf8').slice(0, 400);
          try { const j = JSON.parse(msg); msg = j.error?.message || j.detail?.message || (typeof j.detail === 'string' ? j.detail : msg); } catch {}
          reject(new Error(`VoiceStudio: ${res.statusCode} ${msg}`));
        } else resolve(buf);
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('VoiceStudio demorou demais para responder.')));
    req.on('error', (e) => reject(e.code === 'ECONNREFUSED' ? new Error('VoiceStudio não está aberto. Abra o app VoiceStudio e tente de novo.') : e));
    if (data) req.write(data);
    req.end();
  });
}

async function voicestudioVoices() {
  try {
    const j = JSON.parse((await vsRequest('GET', '/v1/audio/voices', null, 2500)).toString('utf8'));
    const list = (j.voices || j.data || []).filter((v) => v.type === 'profile');
    return [
      { id: 'voicestudio:default', label: 'Voz padrão do motor ativo — VoiceStudio (local)', provider: 'voicestudio', lang: 'multi' },
      ...list.map((v) => ({ id: `voicestudio:${v.voice_id}`, label: `${v.name} — VoiceStudio (local)`, provider: 'voicestudio', lang: v.language || 'multi' })),
    ];
  } catch {
    return [];
  }
}

// A API aceita até 4096 caracteres por pedido: divide por frases.
function splitText(text, max = 3500) {
  const parts = [];
  let cur = '';
  for (const s of text.match(/[^.!?…]+[.!?…]*\s*/g) || [text]) {
    if (cur && (cur + s).length > max) { parts.push(cur.trim()); cur = ''; }
    cur += s;
    while (cur.length > max) { parts.push(cur.slice(0, max)); cur = cur.slice(max); }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

let edgeAvailable = null;
async function hasEdge() {
  if (edgeAvailable !== null) return edgeAvailable;
  try {
    await run('edge-tts', ['--version']);
    edgeAvailable = true;
  } catch {
    edgeAvailable = false;
  }
  return edgeAvailable;
}

export async function listVoices() {
  const voices = [];
  if (IS_WIN) try {
    const { out } = await run('powershell', ['-NoProfile', '-Command', PS_LIST]);
    for (const line of out.split(/\r?\n/).filter(Boolean)) {
      const [name, culture] = line.split('|');
      voices.push({ id: `windows:${name}`, label: `${name} (${culture}) — Windows, offline`, provider: 'windows', lang: culture });
    }
  } catch {}
  if (await hasEdge()) {
    for (const v of EDGE_VOICES) voices.push({ id: `edge:${v}`, label: `${v} — edge-tts (grátis, neural)`, provider: 'edge', lang: v.slice(0, 5) });
  }
  if (clone.available()) {
    for (const v of clone.list()) voices.push({ id: `clone:${v.id}`, label: `${v.name} — voz clonada (Chatterbox, lenta)`, provider: 'clone', lang: v.lang });
  }
  voices.push(...(await voicestudioVoices()));
  const cfg = store.config();
  if (cfg.elevenlabsKey) {
    try {
      const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': cfg.elevenlabsKey } });
      if (r.ok) {
        const j = await r.json();
        for (const v of j.voices || []) voices.push({ id: `elevenlabs:${v.voice_id}`, label: `${v.name} — ElevenLabs`, provider: 'elevenlabs', lang: 'multi' });
      }
    } catch {}
  }
  if (cfg.openaiKey) {
    for (const v of OPENAI_VOICES) voices.push({ id: `openai:${v}`, label: `${v} — OpenAI TTS`, provider: 'openai', lang: 'multi' });
  }
  return voices;
}

// Gera fala para `text` em `outWav`. `rate` vai de -5 a 5 (velocidade).
export async function synth(voiceId, text, outWav, rate = 0, pitch = 0) {
  const [provider, ...rest] = String(voiceId || 'windows:').split(':');
  const voice = rest.join(':');
  const dir = path.dirname(outWav);
  const base = path.basename(outWav, '.wav');
  const txt = path.join(dir, base + '.txt');
  fs.writeFileSync(txt, text, 'utf8');
  const cfg = store.config();
  let raw;
  fs.rmSync(path.join(dir, base + '.words.json'), { force: true }); // tempos de palavra antigos não valem mais

  if (provider === 'edge') {
    raw = path.join(dir, base + '.edge.mp3');
    const pct = `${rate >= 0 ? '+' : ''}${Math.round(rate * 10)}%`;
    // Pela biblioteca Python: além do áudio, salva o tempo de cada palavra (legenda sincronizada).
    try {
      await run(PYTHON, [path.join(store.ROOT, 'lib', 'edge_words.py'), voice, txt, raw, path.join(dir, base + '.words.json'), pct, `${pitch >= 0 ? '+' : ''}${Math.round(pitch)}Hz`]);
    } catch {
      await run('edge-tts', ['--voice', voice, '-f', txt, `--rate=${pct}`, `--pitch=${pitch >= 0 ? '+' : ''}${Math.round(pitch)}Hz`, '--write-media', raw]);
    }
  } else if (provider === 'clone') {
    // Chatterbox: lento sem placa de vídeo (bom para vídeo, não para conversa).
    const meta = clone.list().find((v) => v.id === voice);
    raw = path.join(dir, base + '.clone.wav');
    await clone.say(voice, text, raw, { lang: meta?.lang || 'pt' });
    if (rate) {
      const fast = path.join(dir, base + '.clone2.wav');
      await ffmpeg(['-i', raw, '-af', `atempo=${Math.max(0.5, Math.min(2, 1 + rate * 0.1))}`, fast]);
      fs.rmSync(raw, { force: true });
      raw = fast;
    }
  } else if (provider === 'voicestudio') {
    const parts = splitText(text);
    const files = [];
    for (let i = 0; i < parts.length; i++) {
      const buf = await vsRequest('POST', '/v1/audio/speech', {
        model: 'tts-1', // = o motor que estiver ativo no VoiceStudio
        input: parts[i],
        voice: voice || 'default',
        response_format: 'wav',
        speed: Math.max(0.5, Math.min(2, 1 + rate * 0.1)),
      }, 0); // 0 = sem limite de tempo
      const f = path.join(dir, `${base}.vs${i}.wav`);
      fs.writeFileSync(f, buf);
      files.push(f);
    }
    if (files.length === 1) raw = files[0];
    else {
      raw = path.join(dir, base + '.vs.wav');
      const list = path.join(dir, base + '.vs.txt');
      fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
      await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', raw]);
      for (const f of [...files, list]) fs.rmSync(f, { force: true });
    }
  } else if (provider === 'elevenlabs') {
    if (!cfg.elevenlabsKey) throw new Error('Chave da ElevenLabs não configurada.');
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': cfg.elevenlabsKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
    });
    if (!r.ok) throw new Error(`ElevenLabs: ${r.status} ${await r.text()}`);
    raw = path.join(dir, base + '.el.mp3');
    fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  } else if (provider === 'openai') {
    if (!cfg.openaiKey) throw new Error('Chave da OpenAI não configurada.');
    const r = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.openaiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: voice || 'onyx', input: text, response_format: 'mp3', speed: 1 + rate * 0.1 }),
    });
    if (!r.ok) throw new Error(`OpenAI TTS: ${r.status} ${await r.text()}`);
    raw = path.join(dir, base + '.oa.mp3');
    fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  } else {
    // Windows SAPI — o texto vai por arquivo para evitar problemas de escape.
    if (!IS_WIN) throw new Error('A voz do Windows só existe no PC. Na VPS, escolha uma voz edge-tts (ex.: Antonio) no formato ou no personagem.');
    raw = path.join(dir, base + '.sapi.wav');
    const esc = (s) => s.replace(/'/g, "''");
    const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ${voice ? `try { $s.SelectVoice('${esc(voice)}') } catch {}` : ''} $s.Rate = ${Math.max(-10, Math.min(10, Math.round(rate)))}; $s.SetOutputToWaveFile('${esc(raw)}'); $s.Speak([System.IO.File]::ReadAllText('${esc(txt)}', [System.Text.Encoding]::UTF8)); $s.Dispose()`;
    await run('powershell', ['-NoProfile', '-Command', ps]);
  }
  // Normaliza: 44.1 kHz estéreo + pequeno respiro no fim.
  await ffmpeg(['-i', raw, '-af', 'apad=pad_dur=0.35,loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '2', outWav]);
  fs.rmSync(raw, { force: true });
  return outWav;
}
