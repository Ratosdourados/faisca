// IA pela assinatura Claude (Pro/Max): usa o Claude Code instalado neste PC,
// em modo não interativo (`claude -p`), com saída em JSON validada por schema.
// Só serve para uso pessoal, no PC de quem fez o login no Claude Code.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

let exePath;
function findClaude() {
  if (exePath !== undefined) return exePath;
  const cands = [
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'),
    path.join(os.homedir(), '.local', 'bin', 'claude.exe'),
    path.join(os.homedir(), '.local', 'bin', 'claude'),
  ];
  const where = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', ['claude'], { encoding: 'utf8', windowsHide: true });
  for (const l of (where.stdout || '').split(/\r?\n/)) if (/claude(\.exe)?$/i.test(l.trim())) cands.push(l.trim());
  exePath = cands.find((p) => p && fs.existsSync(p)) || null;
  return exePath;
}

function childEnv() {
  // Sem ANTHROPIC_API_KEY: assim o Claude Code usa o login da assinatura.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  // respostas longas (a animação inteira em HTML) precisam de mais saída
  if (!env.CLAUDE_CODE_MAX_OUTPUT_TOKENS) env.CLAUDE_CODE_MAX_OUTPUT_TOKENS = '128000';
  return env;
}

let statusCache = { at: 0, value: null };
export async function status(force = false) {
  if (!force && statusCache.value && Date.now() - statusCache.at < 60000) return statusCache.value;
  const exe = findClaude();
  let value = { installed: !!exe, loggedIn: false, method: null };
  if (exe) {
    const r = spawnSync(exe, ['auth', 'status'], { encoding: 'utf8', env: childEnv(), cwd: os.tmpdir(), windowsHide: true, timeout: 30000 });
    try {
      const j = JSON.parse(r.stdout);
      value = { installed: true, loggedIn: !!j.loggedIn, method: j.authMethod || null, subscription: j.subscriptionType || null };
    } catch {}
  }
  statusCache = { at: Date.now(), value };
  return value;
}

function friendly(text) {
  const t = String(text || '').replace(/\x1b\[[0-9;]*m/g, '').replace(/\[[0-9;]*m/g, '').trim();
  if (/login|log in|not logged|authenticat|\/login|invalid api key/i.test(t)) return 'O Claude Code não está logado. Abra o PowerShell, rode "claude auth login" e entre com sua conta Claude.';
  if (/usage limit|limit reached|rate limit|session limit|weekly limit/i.test(t)) return 'Limite de uso da sua assinatura Claude atingido. O vídeo pode ser refeito quando o limite renovar. ' + t.slice(0, 160);
  return 'Erro do Claude Code: ' + t.slice(0, 300);
}

function extractJSON(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(s);
  } catch {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
  throw new Error('sem JSON');
}

const SILENCE = Number(process.env.FAISCA_IA_SILENCIO_MS) || 20 * 60 * 1000;

// content: string, ou lista de blocos {type:'text'} / {type:'image', source:{data base64}}.
export async function callJSON({ system, content, schema, effort = 'medium', model, onProgress }) {
  const exe = findClaude();
  if (!exe) throw new Error('Claude Code não encontrado. Instale com: npm install -g @anthropic-ai/claude-code');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'faisca-claude-'));
  try {
    let prompt = '';
    const images = [];
    for (const b of typeof content === 'string' ? [{ type: 'text', text: content }] : content) {
      if (b.type === 'text') prompt += b.text + '\n';
      else if (b.type === 'image') {
        const f = `quadro${images.length + 1}.jpg`;
        fs.writeFileSync(path.join(work, f), Buffer.from(b.source.data, 'base64'));
        images.push(f);
      }
    }
    if (images.length) prompt = `Abra e olhe estas imagens nesta pasta com a ferramenta Read: ${images.join(', ')}.\n\n` + prompt;
    prompt += '\nResponda somente com o objeto JSON pedido.';
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--json-schema', JSON.stringify(schema), '--system-prompt', system, '--no-session-persistence', '--effort', effort];
    if (model) args.push('--model', model);
    if (images.length) args.push('--tools', 'Read', '--allowedTools', 'Read');
    else args.push('--tools', '');

    // Sem limite de tempo: enquanto a IA estiver escrevendo, o Faísca espera. Só uma
    // conexão morta (SILENCE sem chegar nada) é refeita, sozinha, até 3 vezes.
    const attempt = () => new Promise((resolve, reject) => {
      const child = spawn(exe, args, { cwd: work, env: childEnv(), windowsHide: true });
      child.stdout.setEncoding('utf8');
      let rest = '', other = '', se = '', j = null, stalled = false, chars = 0, starts = 0;
      let timer;
      const alive = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; child.kill(); }, SILENCE); };
      const line = (l) => {
        if (!l.trim()) return;
        let e;
        try { e = JSON.parse(l); } catch { other += l + '\n'; return; }
        if (e.type === 'result') j = e;
        const ev = e.type === 'stream_event' ? e.event : null;
        if (ev?.type === 'message_start') { starts++; chars = 0; }
        const d = ev?.type === 'content_block_delta' ? ev.delta : null;
        if (d) { chars += (d.partial_json || d.text || '').length; onProgress?.({ chars, restarts: Math.max(0, starts - 1) }); }
      };
      alive();
      child.stdout.on('data', (d) => {
        alive();
        const parts = (rest + d).split('\n');
        rest = parts.pop();
        parts.forEach(line);
      });
      child.stderr.on('data', (d) => (se += d));
      child.on('error', reject);
      child.on('close', (code) => {
        clearTimeout(timer);
        line(rest);
        if (!j && stalled) return reject(Object.assign(new Error('A IA parou de responder. Tente de novo.'), { stalled }));
        if (!j) return reject(new Error(friendly(se || other || `saiu com código ${code}`)));
        resolve(j);
      });
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    });
    let out;
    for (let n = 1; !out; n++) {
      try { out = await attempt(); } catch (err) { if (!err.stalled || n >= 3) throw err; }
    }
    if (out.is_error || (out.subtype && out.subtype !== 'success')) throw new Error(friendly(out.result || out.subtype));
    if (out.structured_output && typeof out.structured_output === 'object') return out.structured_output;
    try {
      return extractJSON(out.result);
    } catch {
      throw new Error('A IA devolveu um formato inesperado. Tente de novo.');
    }
  } finally {
    // pasta presa (antivírus, OneDrive) não pode jogar fora a resposta da IA
    try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  }
}
