#!/usr/bin/env node
// Bloqueia commits que contenham segredos. Roda no pre-commit (via .githooks)
// e antes de cada envio automático. Analisa só os arquivos preparados (staged).
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const blockedNames = [
  /(^|\/)\.env(\.|$)(?!example$)/i,
  /(^|\/)data\//i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)(credentials|client_secret|token)[^/]*\.json$/i,
  /(^|\/)\.claude\/settings\.local\.json$/i,
];

const valuePatterns = [
  ['chave Anthropic', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['chave OpenAI', /sk-(proj-)?[A-Za-z0-9]{20,}/],
  ['token GitHub', /(ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/],
  ['chave Google API', /AIza[0-9A-Za-z_-]{35}/],
  ['token OAuth Google', /ya29\.[0-9A-Za-z_-]{20,}/],
  ['refresh token Google', /1\/\/0[0-9A-Za-z_-]{40,}/],
  ['client secret Google', /GOCSPX-[0-9A-Za-z_-]{10,}/],
  ['token Slack', /xox[abprs]-[0-9A-Za-z-]{10,}/],
  ['chave AWS', /AKIA[0-9A-Z]{16}/],
  ['token Facebook/Instagram', /EAA[A-Za-z0-9]{40,}/],
  ['chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['JWT', /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/],
  // atribuição literal: apiKey: "xxxxxxxx...", password = '...'
  ['valor em campo sensível', /["']?(api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|refresh[_-]?token|password|senha|passwd)["']?\s*[:=]\s*["'][^"'\s$]{12,}["']/i],
];

const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean);
const problems = [];

for (const f of files) {
  if (blockedNames.some((re) => re.test(f))) { problems.push(`${f}: arquivo proibido no repositório`); continue; }
  if (f === 'scripts/check-secrets.mjs') continue; // contém os próprios padrões
  let content;
  try { content = execFileSync('git', ['show', `:${f}`], { maxBuffer: 64 * 1024 * 1024 }); } catch { continue; }
  if (content.length > 5 * 1024 * 1024 || content.includes(0)) continue; // binário ou grande demais
  const text = content.toString('utf8');
  const lines = text.split(/\r?\n/);
  for (const [label, re] of valuePatterns) {
    const i = lines.findIndex((l) => re.test(l));
    if (i !== -1) problems.push(`${f}:${i + 1}: possível ${label}`);
  }
}

if (problems.length) {
  console.error('\n[check-secrets] Commit BLOQUEADO: possíveis segredos encontrados:');
  for (const p of problems) console.error('  - ' + p);
  console.error('Remova o segredo (use data/db.json ou variáveis de ambiente) e tente de novo.\n');
  process.exit(1);
}
console.log(`[check-secrets] OK (${files.length} arquivo(s) verificados)`);
