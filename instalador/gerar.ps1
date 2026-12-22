# Monta o instalador do Faísca em dist\ (fora do git):
#   dist\Instalar Faisca Studio.exe       (duplo clique)
#   dist\Faisca-Studio-instalador.zip     (para o Claude Code de outra pessoa rodar sem cliques)
# Leva o código atual (sem a pasta data, sem node_modules, sem vídeos) e a chave do Pixabay deste PC,
# que o dono liberou para compartilhar (18/12). Nenhuma outra chave sai daqui.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $raiz 'dist'
$pacote = Join-Path $dist 'pacote'
if (Test-Path $pacote) { Remove-Item -Recurse -Force $pacote }
New-Item -ItemType Directory -Force $pacote | Out-Null

Push-Location $raiz
$fora = '^(animacoes/|instalador/|\.claude/|\.githooks/|AGENTES\.md$|scripts/(auto-sync\.mjs|vps-sync\.sh)$|faisca-studio\.zip$)'
$lista = git ls-files -co --exclude-standard | Where-Object { $_ -notmatch $fora -and (Test-Path $_) }
$tmp = Join-Path $pacote 'lista.txt'
[IO.File]::WriteAllLines($tmp, $lista)
& "$env:SystemRoot\System32\tar.exe" -a -c -f (Join-Path $pacote 'faisca.zip') -T $tmp
if ($LASTEXITCODE -ne 0) { throw 'tar falhou' }
Remove-Item $tmp
node -e "const fs=require('fs');const c=(JSON.parse(fs.readFileSync('data/db.json','utf8')).config)||{};fs.writeFileSync(process.argv[1],JSON.stringify({config:{pixabayKey:c.pixabayKey||''}}))" (Join-Path $pacote 'config-inicial.json')
Pop-Location

Copy-Item (Join-Path $PSScriptRoot 'instalar.ps1'), (Join-Path $PSScriptRoot 'instalar.bat'), (Join-Path $PSScriptRoot 'LEIA-ME.txt') $pacote

$zip = Join-Path $dist 'Faisca-Studio-instalador.zip'
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path (Join-Path $pacote '*') -DestinationPath $zip

$exe = Join-Path $dist 'Instalar Faisca Studio.exe'
$arquivos = @('instalar.bat', 'instalar.ps1', 'faisca.zip', 'config-inicial.json', 'LEIA-ME.txt')
$sed = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=0
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=Instalar ou atualizar o Faisca Studio nesta maquina?
DisplayLicense=
FinishMessage=
TargetName=$exe
FriendlyName=Faisca Studio
AppLaunched=cmd /c instalar.bat
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
SourceFiles=SourceFiles
[Strings]
$(($arquivos | ForEach-Object -Begin { $i = 0 } -Process { "FILE$i=`"$_`""; $i++ }) -join "`r`n")
[SourceFiles]
SourceFiles0=$pacote\
[SourceFiles0]
$(($arquivos | ForEach-Object -Begin { $i = 0 } -Process { "%FILE$i%="; $i++ }) -join "`r`n")
"@
$sedFile = Join-Path $pacote 'faisca.sed'
[IO.File]::WriteAllText($sedFile, $sed)
if (Test-Path $exe) { Remove-Item $exe }
Start-Process -Wait -FilePath "$env:SystemRoot\System32\iexpress.exe" -ArgumentList '/N', '/Q', $sedFile
Remove-Item $sedFile
Get-Item $exe, $zip | ForEach-Object { '{0}  {1:N1} MB' -f $_.Name, ($_.Length / 1MB) }

