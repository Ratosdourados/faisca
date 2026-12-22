# Instalador do Faísca Studio (instala do zero ou atualiza uma instalação antiga).
#
# Uso: duplo clique em "Instalar Faisca Studio.exe", ou
#   powershell -NoProfile -ExecutionPolicy Bypass -File instalar.ps1 [-Destino "C:\pasta"] [-VozClonada] [-SemPerguntas]
#
# - Instala o que falta pelo winget: Node.js 20+, ffmpeg, yt-dlp e Python 3.12.
# - Copia o código novo. A pasta data (canais, formatos, personagens, vídeos, chaves) nunca é apagada:
#   antes de mexer, o db.json ganha uma cópia (db.json.antes-atualizacao-<data>).
# - Python do app em .venv (edge-tts para as vozes neurais grátis, numpy para a trilha, yt-dlp).
# - Chaves que vêm junto (config-inicial.json, ex.: Pixabay) só entram onde o campo está vazio.
# - -VozClonada: instala o Chatterbox (voz clonada) em .venv-voz. Baixa ~3 GB agora e ~3 GB no primeiro uso.
param(
  [string]$Destino = '',
  [switch]$VozClonada,
  [switch]$SemPerguntas,
  [switch]$Teste  # para testar noutra pasta: nao cria atalhos e so fecha o Faisca daquela pasta
)
# 'Continue': no Windows PowerShell, um aviso do npm/pip no stderr viraria erro fatal. Cada passo confere o resultado.
$ErrorActionPreference = 'Continue'
try { $Host.UI.RawUI.WindowTitle = 'Instalador do Faisca Studio' } catch {}
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path

function Passo($t) { Write-Host ''; Write-Host "==> $t" -ForegroundColor Yellow }
function Ok($t) { Write-Host "  $t" -ForegroundColor Green }
function Atualiza-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
function Tem($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Garante($cmd, $wingetId, $nome) {
  if (Tem $cmd) { Ok "$nome ja instalado."; return }
  if (-not (Tem 'winget')) { throw "$nome nao encontrado e o winget nao existe neste Windows. Instale $nome manualmente e rode o instalador de novo." }
  Write-Host "  Instalando $nome..."
  winget install --id $wingetId -e --accept-source-agreements --accept-package-agreements --silent | Out-Host
  Atualiza-Path
  if (-not (Tem $cmd)) { throw "$nome foi instalado mas nao apareceu no PATH. Feche esta janela e rode o instalador de novo." }
}
function Pergunta($texto, $padraoSim) {
  if ($SemPerguntas) { return $padraoSim }
  $r = Read-Host $texto
  if ($padraoSim) { return ($r -notmatch '^[nN]') } else { return ($r -match '^[sSyY]') }
}
# Caminho do python.exe 3.10 a 3.13 do sistema (o "python" da Microsoft Store que só abre a loja não serve)
function Python-Do-Sistema {
  $teste = "import sys;print('%d.%d|%s' % (sys.version_info[0], sys.version_info[1], sys.executable))"
  foreach ($c in @(@('py', '-3.12'), @('py', '-3'), (,'python'))) {
    if (-not (Tem $c[0])) { continue }
    try {
      $extra = @($c | Select-Object -Skip 1)
      $out = & $c[0] @extra -c $teste 2>$null
      if ($LASTEXITCODE -eq 0 -and "$out" -match '^3\.(1[0-3])\|(.+)$') { return $Matches[2].Trim() }
    } catch {}
  }
  return $null
}

# Onde está a instalação antiga? (o -Destino manda; senão o lugar padrão)
if (-not $Destino) {
  $Destino = Join-Path $env:USERPROFILE 'Faisca Studio'
  foreach ($c in @((Join-Path $env:USERPROFILE 'Faisca Studio'), (Join-Path $env:USERPROFILE 'Faísca Studio'), (Join-Path $env:USERPROFILE 'faisca'), (Join-Path $env:USERPROFILE 'Genie'))) {
    if ((Test-Path (Join-Path $c 'server.js')) -and (Select-String -Path (Join-Path $c 'package.json') -Pattern 'faisca-studio' -Quiet -ErrorAction SilentlyContinue)) { $Destino = $c; break }
  }
}

try {
  Write-Host ''
  Write-Host '  Faisca Studio - instalador' -ForegroundColor Cyan
  Write-Host "  Pasta: $Destino"
  $atualizando = Test-Path (Join-Path $Destino 'server.js')
  if ($atualizando) { Write-Host '  Ja existe uma instalacao: vou atualizar o codigo. Seus dados (pasta data) ficam intactos.' }

  Passo 'Verificando programas necessarios'
  Atualiza-Path
  Garante 'node' 'OpenJS.NodeJS.LTS' 'Node.js'
  $v = [int]((node -v).TrimStart('v').Split('.')[0])
  if ($v -lt 20) {
    Write-Host "  Node.js $v e antigo: atualizando..."
    winget upgrade --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements --silent | Out-Host
    Atualiza-Path
    $v = [int]((node -v).TrimStart('v').Split('.')[0])
    if ($v -lt 20) { throw "O Node.js ainda esta na versao $v. Instale a versao LTS em https://nodejs.org e rode de novo." }
  }
  Ok "Node.js $(node -v)"
  Garante 'ffmpeg' 'Gyan.FFmpeg' 'ffmpeg'
  Garante 'yt-dlp' 'yt-dlp.yt-dlp' 'yt-dlp'
  $py = Python-Do-Sistema
  if (-not $py) {
    if (-not (Tem 'winget')) { throw 'Python 3.12 nao encontrado e o winget nao existe. Instale o Python 3.12 (python.org) e rode de novo.' }
    Write-Host '  Instalando Python 3.12...'
    winget install --id Python.Python.3.12 -e --accept-source-agreements --accept-package-agreements --silent | Out-Host
    Atualiza-Path
    $py = Python-Do-Sistema
    if (-not $py) { throw 'O Python foi instalado mas nao apareceu. Feche esta janela e rode o instalador de novo.' }
  }
  Ok "Python $(& $py --version 2>&1)"

  Passo 'Fechando o Faisca, se estiver aberto'
  $abertos = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'server\.js' -and ($_.CommandLine -like "*$Destino*" -or (-not $Teste -and $(Get-NetTCPConnection -LocalPort 4777 -State Listen -ErrorAction SilentlyContinue | Where-Object OwningProcess -eq $_.ProcessId))) }
  foreach ($p in $abertos) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue; Ok "Fechei o Faisca (processo $($p.ProcessId))." }
  if (-not $abertos) { Ok 'Nao estava aberto.' }
  Start-Sleep -Seconds 1

  Passo 'Copiando o Faisca'
  New-Item -ItemType Directory -Force $Destino -ErrorAction Stop | Out-Null
  $db = Join-Path $Destino 'data\db.json'
  if (Test-Path $db) {
    $copia = "$db.antes-atualizacao-$(Get-Date -Format 'yyyy-MM-dd_HHmm')"
    Copy-Item $db $copia -ErrorAction Stop
    Ok "Copia dos seus dados: $copia"
  }
  # código antigo sai (arquivos que não existem mais na versão nova); data, .venv e node_modules ficam
  foreach ($d in @('lib', 'public', 'supervisor', 'animacao')) {
    $p = Join-Path $Destino $d
    if (Test-Path $p) { Remove-Item -Recurse -Force $p -ErrorAction Stop }
  }
  Expand-Archive -Path (Join-Path $aqui 'faisca.zip') -DestinationPath $Destino -Force -ErrorAction Stop
  Ok 'Codigo novo copiado.'

  Passo 'Instalando dependencias do app (pode levar alguns minutos)'
  Push-Location $Destino
  $env:PUPPETEER_SKIP_DOWNLOAD = '1'
  npm ci --no-audit --no-fund 2>&1 | ForEach-Object { "$_" } | Out-Host
  if ($LASTEXITCODE -ne 0) {
    Write-Host '  npm ci falhou; tentando npm install...'
    npm install --no-audit --no-fund 2>&1 | ForEach-Object { "$_" } | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'A instalacao das dependencias falhou. Confira a internet e rode o instalador de novo.' }
  }
  Pop-Location
  Ok 'Dependencias instaladas.'

  Passo 'Python do app (vozes neurais gratis, trilha sonora)'
  $venv = Join-Path $Destino '.venv'
  $vpy = Join-Path $venv 'Scripts\python.exe'
  if (-not (Test-Path $vpy)) { & $py -m venv $venv; if ($LASTEXITCODE -ne 0) { throw 'Nao consegui criar o .venv do Python.' } }
  & $vpy -m pip install --quiet --upgrade pip 2>&1 | Out-Null
  & $vpy -m pip install --quiet --upgrade edge-tts numpy yt-dlp 2>&1 | ForEach-Object { "$_" } | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'Nao consegui instalar edge-tts e numpy no Python do app.' }
  Ok 'edge-tts, numpy e yt-dlp instalados em .venv.'

  Passo 'Configuracoes que vem junto'
  $ini = Join-Path $aqui 'config-inicial.json'
  if (Test-Path $ini) {
    Push-Location $Destino
    node scripts/config-inicial.mjs $ini | Out-Host
    Pop-Location
  } else { Ok 'Nenhuma.' }

  Passo 'Voz clonada (Chatterbox, opcional)'
  $vozPy = Join-Path $Destino '.venv-voz\Scripts\python.exe'
  if (Test-Path $vozPy) { Ok 'Ja instalada.' }
  elseif ($VozClonada -or (Pergunta '  Instalar a voz clonada? Baixa uns 6 GB e, sem placa NVIDIA, gera ~20 s por segundo de fala. (s/N)' $false)) {
    $vv = Join-Path $Destino '.venv-voz'
    & $py -m venv $vv
    & $vozPy -m pip install --quiet --upgrade pip 2>&1 | Out-Null
    $nvidia = [bool](Get-Command nvidia-smi -ErrorAction SilentlyContinue)
    $idx = if ($nvidia) { 'https://download.pytorch.org/whl/cu124' } else { 'https://download.pytorch.org/whl/cpu' }
    Write-Host "  Instalando o torch ($(if ($nvidia) {'placa NVIDIA'} else {'sem placa de video'}))..."
    & $vozPy -m pip install torch==2.6.0 torchaudio==2.6.0 --index-url $idx 2>&1 | ForEach-Object { "$_" } | Out-Host
    & $vozPy -m pip install chatterbox-tts==0.1.7 2>&1 | ForEach-Object { "$_" } | Out-Host
    & $vozPy -m pip install --no-deps --force-reinstall 'https://github.com/resemble-ai/chatterbox/archive/ab55923c27757c90cfcc407baa57dc25a7d25217.zip' 2>&1 | ForEach-Object { "$_" } | Out-Host
    & $vozPy -c "from chatterbox.mtl_tts import ChatterboxMultilingualTTS; print('ok')" 2>&1 | ForEach-Object { "$_" } | Out-Host
    if ($LASTEXITCODE -ne 0) { Write-Host '  A voz clonada nao ficou pronta; o resto do Faisca funciona normal.' -ForegroundColor Red }
    else { Ok 'Voz clonada instalada (o modelo, ~3 GB, baixa no primeiro uso). Clone vozes em Configuracoes > Vozes clonadas.' }
  } else { Ok 'Pulada (da para instalar depois rodando o instalador com -VozClonada).' }

  Passo 'Criando atalhos'
  if (-not $Teste) {
  $ws = New-Object -ComObject WScript.Shell
  $bat = Join-Path $Destino 'Iniciar Faisca.bat'
  foreach ($l in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
    $s = $ws.CreateShortcut((Join-Path $l 'Faisca Studio.lnk'))
    $s.TargetPath = $bat
    $s.WorkingDirectory = $Destino
    $s.IconLocation = "$env:SystemRoot\System32\shell32.dll,137"
    $s.Description = 'Abrir o Faisca Studio'
    $s.Save()
  }
  Ok 'Atalho "Faisca Studio" na Area de Trabalho e no Menu Iniciar.'
  } else { Ok 'Teste: sem atalhos.' }

  Passo 'Claude (a IA que escreve os roteiros)'
  if (Tem 'claude') { Ok 'Claude Code encontrado: o Faisca usa a sua assinatura do Claude. Se nunca entrou, rode "claude" uma vez e faca login.' }
  else { Write-Host '  Claude Code nao encontrado. Instale (https://claude.com/claude-code) e faca login, ou cole uma chave da API da Anthropic em Configuracoes.' -ForegroundColor Red }

  Write-Host ''
  Write-Host '  Pronto! O Faisca foi instalado.' -ForegroundColor Green
  Write-Host '  Endereco: http://localhost:4777'
  Write-Host '  YouTube, Instagram e TikTok: conecte as suas contas em Configuracoes.'
  Write-Host ''
  if (Pergunta '  Abrir o Faisca agora? (S/n)' (-not $SemPerguntas)) { Start-Process -FilePath $bat -WorkingDirectory $Destino }
} catch {
  Write-Host ''
  Write-Host "  ERRO: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host ''
  if (-not $SemPerguntas) { Read-Host '  Aperte Enter para fechar' }
  exit 1
}
