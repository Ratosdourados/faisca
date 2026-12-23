// O que muda entre o PC (Windows) e a VPS (Linux). Tudo pode ser trocado por
// variável de ambiente no serviço da VPS.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const IS_WIN = process.platform === 'win32';

// Python com edge-tts e numpy (na VPS: o venv do Faísca).
const first = (list) => list.find((p) => fs.existsSync(p));
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// O instalador do Windows cria .venv dentro da pasta do app; senão, o python do sistema.
export const PYTHON = process.env.FAISCA_PYTHON
  || first(IS_WIN ? [path.join(APP, '.venv', 'Scripts', 'python.exe')] : [path.join(APP, '.venv', 'bin', 'python')])
  || (IS_WIN ? 'python' : 'python3');

// Navegador que grava as animações HTML. No PC: o Edge. Na VPS: o Chromium do
// playwright (npx playwright-core install chromium), sem placa de vídeo.
export function browserLaunch() {
  if (process.env.FAISCA_BROWSER) return { executablePath: process.env.FAISCA_BROWSER, args: SOFT_GL };
  if (IS_WIN) {
    const edge = first(['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe']);
    return {
      ...(edge ? { executablePath: edge } : { channel: 'msedge' }),
      args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
    };
  }
  return { args: SOFT_GL };
}
// WebGL por software (SwiftShader): é o que dá numa máquina sem placa de vídeo.
const SOFT_GL = ['--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle', '--no-sandbox'];

// Fontes das legendas. No Linux usamos equivalentes livres (apt: fonts-liberation,
// fonts-dejavu-core, fonts-comic-neue, fonts-noto-core).
const WIN_FONTS = {
  arialbd: 'C:/Windows/Fonts/arialbd.ttf',
  impact: 'C:/Windows/Fonts/impact.ttf',
  consola: 'C:/Windows/Fonts/consolab.ttf',
  comicbd: 'C:/Windows/Fonts/comicbd.ttf',
  georgiab: 'C:/Windows/Fonts/georgiab.ttf',
  segoeuib: 'C:/Windows/Fonts/segoeuib.ttf',
  verdanab: 'C:/Windows/Fonts/verdanab.ttf',
  trebucbd: 'C:/Windows/Fonts/trebucbd.ttf',
};
const T = '/usr/share/fonts/truetype';
const LINUX_FONTS = {
  arialbd: [`${T}/liberation/LiberationSans-Bold.ttf`, `${T}/liberation2/LiberationSans-Bold.ttf`],
  impact: [fileURLToPath(new URL('../fontes/Anton-Regular.ttf', import.meta.url)), `${T}/dejavu/DejaVuSansCondensed-Bold.ttf`, `${T}/liberation/LiberationSansNarrow-Bold.ttf`],
  consola: [`${T}/dejavu/DejaVuSansMono-Bold.ttf`, `${T}/liberation/LiberationMono-Bold.ttf`],
  comicbd: [`${T}/comic-neue/ComicNeue-Bold.ttf`, '/usr/share/fonts/opentype/comic-neue/ComicNeue-Bold.otf'],
  georgiab: [`${T}/dejavu/DejaVuSerif-Bold.ttf`, `${T}/liberation/LiberationSerif-Bold.ttf`],
  segoeuib: [`${T}/noto/NotoSans-Bold.ttf`, `${T}/dejavu/DejaVuSans-Bold.ttf`],
  verdanab: [`${T}/dejavu/DejaVuSans-Bold.ttf`],
  trebucbd: [`${T}/noto/NotoSans-Bold.ttf`, `${T}/dejavu/DejaVuSans-Bold.ttf`],
};
export const FONTS = IS_WIN
  ? WIN_FONTS
  : Object.fromEntries(Object.entries(LINUX_FONTS).map(([k, list]) => [k, first(list) || first(LINUX_FONTS.arialbd) || `${T}/dejavu/DejaVuSans-Bold.ttf`]));

// Python com o Chatterbox (voz clonada). Na VPS: /opt/faisca/.venv-voz. No PC: o
// venv da voz do Ultron, se existir. Sem ele, as vozes clonadas não aparecem.
export const CLONE_PYTHON = process.env.FAISCA_CLONE_PYTHON
  || first(IS_WIN
    ? [path.join(APP, '.venv-voz', 'Scripts', 'python.exe'), path.join(os.homedir(), 'ultron', 'voice', '.venv', 'Scripts', 'python.exe')]
    : ['/opt/faisca/.venv-voz/bin/python'])
  || null;
