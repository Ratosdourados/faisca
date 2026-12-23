// Gera a imagem de prévia (parada) de cada estilo de animação: a mesma cena nos 12
// estilos, desenhada pela mesma IA e pelo mesmo guia que fazem os vídeos.
//   node scripts/previas-estilos.mjs [slug ...]   → public/estilos-anim/<slug>.jpg
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { ANIM_STYLES, guideOf } from '../lib/estilos.js';
import { callJSON } from '../lib/claudecode.js';
import { browserLaunch } from '../lib/plataforma.js';
import { ROOT } from '../lib/store.js';

const OUT = path.join(ROOT, 'public', 'estilos-anim');
const WORK = path.join(ROOT, 'data', 'previas-estilos');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(WORK, { recursive: true });
const SCENE = `Uma menina de cabelo cacheado, casaco vermelho e mochila amarela acena, sorrindo, ao lado de um cachorro caramelo sentado. Os dois estão grandes, em primeiro plano, no centro (a menina ocupa uns 65% da altura do quadro). Atrás: uma casinha com janela acesa, uma árvore, colinas e o céu de fim de tarde com sol baixo e nuvens.`;
const schema = { type: 'object', additionalProperties: false, required: ['html'], properties: { html: { type: 'string', description: 'o arquivo HTML completo' } } };
const SYSTEM = `Você é diretor de arte e programador gráfico. Desenha UMA imagem parada (não é animação) num único arquivo HTML, que serve de amostra de um estilo de animação: quem olha tem que reconhecer o estilo na hora.
- 1280x720 px, <div id="stage"> no canto superior esquerdo, body margin 0, overflow hidden. Tudo desenhado em código, sem arquivos externos. Sem nenhum texto na imagem.
- Estilo 3D: three.js 0.170 por importmap ("three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"), preserveDrawingBuffer true, antialias, pixelRatio 1, sombras suaves. Estilo 2D: canvas.
- Desenhe uma vez e então faça window.READY = true. Sem laço de animação.
- Capriche na anatomia: rosto simpático com olhos e boca bem posicionados, braços e pernas ligados ao corpo, cachorro reconhecível de frente ou de 3/4. Rosto bem iluminado, sem sombra escura no queixo ou na boca (parece barba). Composição limpa, nada cortado.
- Código enxuto (até umas 500 linhas).`;

async function shot(browser, file, jpg) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(file).href);
  const ok = await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }).then(() => true, () => false);
  await page.waitForTimeout(400);
  await page.screenshot({ path: jpg, type: 'jpeg', quality: 86 });
  await page.close();
  return ok && !errors.length ? null : errors.slice(0, 5).join('\n') || 'window.READY não ficou true';
}

const want = process.argv.slice(2);
const list = ANIM_STYLES.filter((a) => !want.length || want.includes(a.slug));
const browser = await chromium.launch(browserLaunch());
const queue = [...list];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let a; (a = queue.shift()); ) {
    const t = Date.now();
    const file = path.join(WORK, a.slug + '.html');
    const jpg = path.join(OUT, a.slug + '.jpg');
    try {
      const base = `Estilo: ${a.name} (${a.about}) Motor: ${a.engine === '3d' ? 'three.js' : 'canvas 2D'}.\nGuia do estilo:\n${guideOf(a).guide}\n\nCena:\n${SCENE}`;
      let { html } = await callJSON({ system: SYSTEM, content: base, schema, effort: 'medium', model: 'claude-opus-5-5' });
      for (let n = 0; ; n++) {
        fs.writeFileSync(file, html);
        const err = await shot(browser, file, jpg);
        if (!err || n >= 1) { console.log(a.slug, err ? 'COM ERRO: ' + err : 'ok', Math.round((Date.now() - t) / 1000) + 's'); break; }
        ({ html } = await callJSON({ system: SYSTEM, content: `${base}\n\nEste HTML deu erro:\n${err}\n<atual>\n${html}\n</atual>\nDevolva o HTML completo corrigido.`, schema, effort: 'medium', model: 'claude-opus-5-5' }));
      }
    } catch (e) { console.log(a.slug, 'FALHOU', e.message); }
  }
}));
await browser.close();
process.exit(0);
