#!/usr/bin/env node
// Envio automático: commit + push de todas as alterações para origin/main.
// A checagem de segredos roda no pre-commit (.githooks/pre-commit); se ela
// bloquear, nada é enviado. Chamado pelo hook "Stop" do Claude Code ou à mão:
//   node scripts/auto-sync.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (args, opts = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

// VPS: traz o que os agentes mudaram lá e envia o código novo (lá, o
// faisca-sync aplica e reinicia o serviço). Sem VPS (offline), segue a vida.
function syncVps() {
  if (run(['remote']).split(/\s+/).includes('vps')) {
    try {
      run(['pull', '--no-rebase', '--no-edit', 'vps', 'main'], { timeout: 60000 });
      run(['push', 'vps', 'HEAD:main'], { timeout: 60000 });
      run(['push', 'origin', 'HEAD:main']);
      console.log('[auto-sync] VPS sincronizada.');
    } catch (e) {
      console.error('[auto-sync] VPS não sincronizada (tenta de novo na próxima): ' + String(e.stderr || e.message).slice(0, 300));
    }
  }
}

try {
  run(['add', '-A']);
  if (!run(['diff', '--cached', '--name-only']).trim()) { syncVps(); process.exit(0); } // nada mudou aqui

  const stamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  try {
    run(['commit', '-m', `Atualização automática (${stamp})`]);
  } catch (e) {
    // pre-commit bloqueou (segredo) ou outro erro: desfaz o stage e avisa
    run(['reset', '-q']);
    console.error('[auto-sync] Commit não feito:\n' + (e.stderr || e.stdout || e.message));
    process.exit(2); // código 2 no hook Stop mostra a mensagem ao Claude
  }

  try {
    run(['push', 'origin', 'HEAD:main']);
  } catch {
    // remoto mudou: integra e tenta de novo
    run(['pull', '--no-rebase', '--no-edit', 'origin', 'main']);
    run(['push', 'origin', 'HEAD:main']);
  }
  console.log('[auto-sync] Alterações enviadas para o GitHub.');

  syncVps();
} catch (e) {
  console.error('[auto-sync] Falha ao enviar:\n' + (e.stderr || e.message));
  process.exit(2);
}
