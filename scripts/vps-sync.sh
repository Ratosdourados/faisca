#!/bin/bash
# Sincroniza o código do Faísca na VPS (roda em /opt/faisca/app).
# - Guarda (commit) o que os agentes mudaram no código.
# - Junta com o que veio do PC (repositório /opt/faisca/faisca.git, remoto "origin").
# - Envia de volta para o repositório da VPS (o PC puxa de lá e manda ao GitHub).
# - Se o código do servidor mudou, reinicia o serviço (a fila de vídeos retoma sozinha).
# Chamado pelo timer faisca-sync (a cada 5 min) e pelo hook post-receive do repositório.
set -u
APP=/opt/faisca/app
exec 9>/opt/faisca/.sync.lock
flock -n 9 || exit 0
cd "$APP" || exit 1
export GIT_AUTHOR_NAME="Agentes (VPS)" GIT_AUTHOR_EMAIL="agentes@vps.local" GIT_COMMITTER_NAME="Agentes (VPS)" GIT_COMMITTER_EMAIL="agentes@vps.local"

before=$(git rev-parse HEAD)
git add -A
if ! git diff --cached --quiet; then
  git commit -q -m "Mudança dos agentes na VPS ($(TZ=America/Sao_Paulo date '+%d/%m/%Y %H:%M'))" || { git reset -q; echo "[vps-sync] commit falhou"; exit 2; }
fi
if ! git pull -q --no-rebase --no-edit origin main; then
  echo "[vps-sync] conflito ao juntar com o PC: resolva em $APP (git status)"; git merge --abort 2>/dev/null; exit 3
fi
git push -q origin HEAD:main 2>/dev/null || true
after=$(git rev-parse HEAD)

[ "$before" = "$after" ] && exit 0
changed=$(git diff --name-only "$before" "$after")
if echo "$changed" | grep -qE '^package(-lock)?\.json$'; then npm ci --omit=dev --no-audit --no-fund -q; fi
if echo "$changed" | grep -qvE '^(public/|docs/|README|AGENTES|animacao/estilos/)'; then
  sudo -n /usr/bin/systemctl restart faisca && echo "[vps-sync] serviço reiniciado"
fi
echo "[vps-sync] $before -> $after"
