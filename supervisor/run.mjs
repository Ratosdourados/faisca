// Supervisor de similaridade: compara o Faísca com o app original (genieytb.com)
// função por função e visualmente, e dá uma nota de 0 a 100.
//
//   npm run supervisor            -> testes sem chaves (grátis, nada é enviado a lugar nenhum)
//   npm run supervisor -- --live  -> usa as chaves salvas em data/db.json (YouTube/Claude/Kiwify reais)
//
// O app original é pago e roda no PC do assinante, então não dá para executá-lo aqui.
// A referência é o que ele publica: a página de vendas (recursos, FAQ, tokens de design)
// e as capturas de tela oficiais de cada aba (cache em supervisor/original/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { seedDemo } from './demo.mjs';
import { FEATURES } from './checks.mjs';
import { compareImages } from './visual.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const ORIG = path.join(HERE, 'original');
const REPORT = path.join(HERE, 'report');
const LIVE = process.argv.includes('--live');
const SKIP_RENDER = process.argv.includes('--quick');
const log = (...a) => console.log('[supervisor]', ...a);

// ---------- instâncias isoladas do app ----------
async function startApp(name, port, dataDir, env = {}) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), NO_OPEN: '1', FAISCA_DATA_DIR: dataDir, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/status')).ok) return { name, base, child, dataDir, logs: () => out };
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`${name} não subiu:\n${out}`);
}

function updateServer() {
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ version: '99.0.0', notes: 'versão de teste do supervisor', url: 'https://example.invalid' }));
    });
    s.listen(0, '127.0.0.1', () => resolve({ server: s, url: `http://127.0.0.1:${s.address().port}/latest.json` }));
  });
}

// ---------- referência do original ----------
async function originalReference(browser) {
  fs.mkdirSync(ORIG, { recursive: true });
  const cache = path.join(ORIG, 'reference.json');
  const shots = ['ideas-zoom', 'moldes-canais', 'producao', 'upload', 'painel'];
  let ref = fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, 'utf8')) : null;
  try {
    const page = await browser.newPage();
    await page.goto('https://www.genieytb.com/', { waitUntil: 'networkidle', timeout: 30000 });
    const live = await page.evaluate(() => {
      const cs = getComputedStyle(document.body);
      const btn = [...document.querySelectorAll('a,button')].find((b) => parseFloat(getComputedStyle(b).borderRadius) > 0);
      const vars = {};
      for (const sh of document.styleSheets) {
        try {
          for (const r of sh.cssRules) if (r.selectorText === ':root') for (const p of r.style) if (p.startsWith('--')) vars[p] = r.style.getPropertyValue(p).trim();
        } catch {}
      }
      return { bg: cs.backgroundColor, color: cs.color, font: cs.fontFamily, fontSize: cs.fontSize, buttonRadius: btn ? getComputedStyle(btn).borderRadius : null, vars, text: document.body.innerText };
    });
    await page.close();
    for (const s of shots) {
      const r = await fetch(`https://www.genieytb.com/img/${s}.webp`);
      if (r.ok) fs.writeFileSync(path.join(ORIG, `${s}.webp`), Buffer.from(await r.arrayBuffer()));
    }
    ref = { ...live, fetchedAt: new Date().toISOString(), source: 'ao vivo' };
    fs.writeFileSync(cache, JSON.stringify(ref, null, 1));
  } catch (e) {
    if (!ref) throw new Error('Sem internet e sem cache da referência: ' + e.message);
    ref.source = 'cache de ' + ref.fetchedAt;
  }
  return ref;
}

// ---------- capturas das nossas telas ----------
const SCREENS = [
  { id: 'ideias', orig: 'ideas-zoom', label: 'Formatos (referências do canal)', hash: 'formatos', clipFrom: '#v-formatos', size: [1600, 867] },
  { id: 'moldes', orig: 'moldes-canais', label: 'Formatos', hash: 'formatos', size: [2000, 492] },
  { id: 'producao', orig: 'producao', label: 'Upload › Produção (com configuração aberta)', hash: 'upload', size: [2000, 1250], prep: async (p) => { await p.click('[data-tab="producao"]'); await p.click('.prow [data-pop="pcfg"]'); } },
  { id: 'fila', orig: 'upload', label: 'Upload › Fila de Upload', hash: 'upload', size: [2000, 1479], prep: async (p) => p.click('[data-tab="fila"]') },
  { id: 'painel', orig: 'painel', label: 'Painel', hash: 'painel', size: [2000, 1250] },
];
// As capturas oficiais correspondem a uma janela de ~1400 px de largura (medido pelo
// tamanho do texto da navegação), exportadas com 2000 px.
const CSS_W = 1400;
const DSF = 2000 / CSS_W;

async function captureOurs(browser, base) {
  const out = {};
  fs.mkdirSync(path.join(REPORT, 'img'), { recursive: true });
  for (const s of SCREENS) {
    s.viewport = { width: CSS_W, height: Math.round(s.size[1] / DSF) };
    const ctx = await browser.newContext({ viewport: { ...s.viewport, height: Math.max(700, s.viewport.height) }, deviceScaleFactor: DSF });
    const page = await ctx.newPage();
    await page.goto(`${base}/#${s.hash}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    if (s.prep) {
      await s.prep(page);
      await page.waitForTimeout(500);
    }
    const file = path.join(REPORT, 'img', `nosso-${s.id}.png`);
    if (s.clipFrom) {
      const box = await page.locator(s.clipFrom).boundingBox();
      const h = (s.size[1] / s.size[0]) * box.width;
      await page.setViewportSize({ width: CSS_W, height: Math.ceil(box.y + h + 10) });
      await page.screenshot({ path: file, clip: { x: box.x, y: box.y, width: box.width, height: h } });
    } else {
      await page.screenshot({ path: file, clip: { x: 0, y: 0, width: CSS_W, height: s.viewport.height } });
    }
    out[s.id] = file;
    await ctx.close();
  }
  return out;
}

// Coleta, na interface rodando, os elementos que o original mostra nas capturas.
async function inspectUi(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const ui = { errors: [] };
  page.on('pageerror', (e) => ui.errors.push(e.message));
  await page.goto(`${base}/#formatos`, { waitUntil: 'networkidle' });
  ui.nav = await page.$$eval('#tabs button', (b) => b.map((x) => x.childNodes[0].textContent.trim()));
  ui.font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  ui.bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ui.color = await page.evaluate(() => getComputedStyle(document.body).color);
  ui.buttonRadius = await page.evaluate(() => getComputedStyle(document.querySelector('.btn')).borderRadius);
  ui.ideias = await page.evaluate(() => ({
    text: document.querySelector('#v-formatos').innerText,
    placeholder: document.querySelector('#v-formatos textarea')?.placeholder || '',
    sort: [...document.querySelectorAll('#v-formatos select option')].map((o) => o.textContent),
    chips: document.querySelectorAll('#v-formatos .vcard .chip').length,
    cards: document.querySelectorAll('#v-formatos .vcard').length,
  }));
  const t0 = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('#themeBtn');
  const t1 = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('#themeBtn');
  ui.theme = { before: t0, after: t1 };
  await page.goto(`${base}/#formatos`, { waitUntil: 'networkidle' });
  ui.moldes = await page.evaluate(() => document.querySelector('#v-formatos').innerText);
  await page.goto(`${base}/#upload`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  ui.upload = await page.evaluate(() => document.querySelector('#v-upload').innerText);
  await page.click('.prow [data-pop="pcfg"]');
  await page.waitForTimeout(300);
  ui.pcfg = await page.evaluate(() => document.querySelector('.pop')?.innerText || '');
  await page.keyboard.press('Escape');
  await page.click('[data-tab="fila"]');
  await page.waitForTimeout(300);
  ui.fila = await page.evaluate(() => document.querySelector('#v-upload').innerText);
  await page.click('[data-tab="agendados"]');
  await page.waitForTimeout(300);
  ui.agendados = await page.evaluate(() => document.querySelector('#v-upload').innerText);
  await page.goto(`${base}/#painel`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  ui.painel = await page.evaluate(() => ({
    text: document.querySelector('#v-painel').innerText,
    charts: document.querySelectorAll('#v-painel svg.chart').length,
    mtabs: document.querySelectorAll('#v-painel .dcard')[0]?.querySelectorAll('.mtabs > *').length || 0,
    dates: document.querySelectorAll('#v-painel input[type=date]').length,
    month: !!document.querySelector('#v-painel select'),
  }));
  await ctx.close();
  return ui;
}

// ---------- relatório ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function writeReport(r) {
  const color = (n) => (n >= 85 ? '#39FF6A' : n >= 65 ? '#F5C542' : '#FF3B47');
  const groups = [...new Set(r.features.map((f) => f.area))];
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Supervisor · ${r.overall}/100</title>
<style>
@font-face{font-family:Geist;src:url(/fonts/geist-sans/Geist-Variable.woff2) format('woff2')}
body{background:#0A0A0A;color:#F5F5F5;font:15px/1.5 Geist,system-ui,sans-serif;margin:0;padding:32px 40px}
h1{font-size:30px;margin:0 0 4px}h2{margin:40px 0 12px;font-size:22px}h3{margin:24px 0 8px;font-size:16px;color:#B5B5B5}
.mut{color:#8C8C8C}.big{display:flex;gap:16px;flex-wrap:wrap;margin:20px 0}
.box{background:#121212;border:1px solid #262626;border-radius:14px;padding:16px 20px;min-width:180px}
.box b{display:block;font-size:40px;line-height:1.1}
table{border-collapse:collapse;width:100%;background:#121212;border-radius:14px;overflow:hidden}
td,th{padding:8px 12px;border-bottom:1px solid #262626;text-align:left;vertical-align:top}th{color:#8C8C8C;font-weight:500}
.st{display:inline-block;padding:1px 10px;border-radius:999px;font-size:13px;font-weight:600}
.ok{background:#0f3d1c;color:#39FF6A}.parcial{background:#3d340f;color:#F5C542}.falha{background:#3d0f12;color:#FF3B47}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:8px}.pair img{width:100%;border-radius:10px;border:1px solid #262626}
.pair div span{display:block;color:#8C8C8C;font-size:13px;margin-bottom:4px}
code{font-family:'Geist Mono',monospace;font-size:13px;color:#B5B5B5}
</style></head><body>
<h1>Supervisor de similaridade</h1>
<div class="mut">Faísca × app original · ${esc(new Date(r.at).toLocaleString('pt-BR'))} · referência: ${esc(r.refSource)} · modo ${r.live ? 'com chaves reais (--live)' : 'sem chaves'}</div>
<div class="big">
 <div class="box"><span class="mut">Nota geral</span><b style="color:${color(r.overall)}">${r.overall}</b><span class="mut">de 100</span></div>
 <div class="box"><span class="mut">Funções (60%)</span><b>${r.functional}</b><span class="mut">${r.features.filter((f) => f.status === 'ok').length}/${r.features.length} ok</span></div>
 <div class="box"><span class="mut">Aparência (40%)</span><b>${r.visual}</b><span class="mut">telas ${r.screensAvg} · design ${r.design.score}</span></div>
</div>
<p class="mut">O app original é pago e roda no PC de quem assina, então não pode ser executado aqui. Cada função listada na página de vendas/FAQ e nas capturas oficiais foi verificada <b>executando</b> o Faísca (API, renderização real com ffmpeg, interface no navegador). Funções que dependem de contas externas (Claude, YouTube, Kiwify) contam como parciais sem chaves; rode com <code>--live</code> para testá-las de verdade.</p>
<h2>Funções</h2>
${groups.map((g) => `<h3>${esc(g)}</h3><table><tr><th style="width:32%">Função do original</th><th style="width:9%">Status</th><th>Evidência no Faísca</th><th style="width:6%">Peso</th></tr>
${r.features.filter((f) => f.area === g).map((f) => `<tr><td>${esc(f.name)}</td><td><span class="st ${f.status}">${f.status}</span></td><td>${esc(f.evidence)}</td><td class="mut">${f.weight}</td></tr>`).join('')}</table>`).join('')}
<h2>Telas lado a lado</h2>
${r.screens.map((s) => `<h3>${esc(s.label)} — ${s.score}/100 <span class="mut" style="font-weight:400">(paleta ${s.m.palette} · tom ${s.m.tone} · cor ${s.m.color} · layout ${s.m.layout} · SSIM ${s.m.ssim})</span></h3>
<div class="pair"><div><span>Original</span><img src="img/orig-${s.id}.png"></div><div><span>Faísca</span><img src="img/nosso-${s.id}.png"></div></div>`).join('')}
<h2>Design</h2><table>${r.design.items.map((d) => `<tr><td>${esc(d.name)}</td><td><span class="st ${d.score >= 0.85 ? 'ok' : d.score >= 0.5 ? 'parcial' : 'falha'}">${Math.round(d.score * 100)}</span></td><td>${esc(d.evidence)}</td></tr>`).join('')}</table>
</body></html>`;
  fs.writeFileSync(path.join(REPORT, 'index.html'), html);
  fs.writeFileSync(path.join(REPORT, 'resultado.json'), JSON.stringify(r, null, 1));
}

// ---------- principal ----------
const rgb = (s) => (String(s).match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
const colorSim = (a, b) => {
  const [x, y] = [rgb(a), rgb(b)];
  if (x.length < 3 || y.length < 3) return 0;
  return Math.max(0, 1 - Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) / 120);
};

async function main() {
  const { chromium } = await import('playwright-core');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'faisca-supervisor-'));
  const apps = [];
  const upd = await updateServer();
  let browser;
  try {
    log('preparando dados de demonstração…');
    seedDemo(path.join(tmp, 'demo'));
    const funcDir = path.join(tmp, 'func');
    fs.mkdirSync(funcDir, { recursive: true });
    const realDb = path.join(ROOT, 'data', 'db.json');
    const config = LIVE && fs.existsSync(realDb) ? JSON.parse(fs.readFileSync(realDb, 'utf8')).config || {} : {};
    if (!LIVE) config.aiProvider = 'api'; // sem --live não gasta o limite da sua assinatura
    if (!config.googleClientId)Object.assign(config, { googleClientId: 'supervisor-teste.apps.googleusercontent.com', googleClientSecret: 'teste' });
    fs.writeFileSync(path.join(funcDir, 'db.json'), JSON.stringify({ config }));

    log('subindo duas instâncias isoladas (demo e funcional)…');
    const demo = await startApp('demo', 4798, path.join(tmp, 'demo'), { FAISCA_DEMO: '1' });
    apps.push(demo);
    const func = await startApp('funcional', 4797, funcDir, { FAISCA_UPDATE_URL: upd.url });
    apps.push(func);

    browser = await chromium.launch({ channel: 'msedge', headless: true });
    log('lendo a referência do original…');
    const ref = await originalReference(browser);

    log('inspecionando a interface…');
    const ui = await inspectUi(browser, demo.base);

    log('capturando telas…');
    const ours = await captureOurs(browser, demo.base);
    const screens = [];
    for (const s of SCREENS) {
      const origPng = path.join(REPORT, 'img', `orig-${s.id}.png`);
      spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', path.join(ORIG, `${s.orig}.webp`), origPng], { windowsHide: true });
      const m = await compareImages(origPng, ours[s.id]);
      screens.push({ id: s.id, label: s.label, score: m.score, m });
      log(`  ${s.label}: ${m.score}`);
    }
    const screensAvg = Math.round(screens.reduce((a, s) => a + s.score, 0) / screens.length);

    const navRef = ['Formatos', 'Personagens', 'Upload', 'Painel'];
    const design = { items: [] };
    const di = (name, score, evidence) => design.items.push({ name, score: Math.max(0, Math.min(1, score)), evidence });
    di('Cor de fundo', colorSim(ui.bg, ref.bg), `original ${ref.bg} · nosso ${ui.bg}`);
    di('Cor do texto', colorSim(ui.color, ref.color), `original ${ref.color} · nosso ${ui.color}`);
    const fam = (f) => String(f).split(',')[0].replace(/["']/g, '').trim().toLowerCase();
    di('Fonte', fam(ui.font) === fam(ref.font) ? 1 : /geist/i.test(ui.font) && /geist/i.test(ref.font) ? 0.9 : 0.2, `original ${ref.font} · nosso ${ui.font}`);
    const pill = (r) => parseFloat(r) >= 20;
    di('Botões em pílula', pill(ui.buttonRadius) === pill(ref.buttonRadius ?? '999px') ? 1 : 0.3, `raio original ${ref.buttonRadius} · nosso ${ui.buttonRadius}`);
    di('Abas e ordem da navegação', navRef.filter((n, i) => ui.nav[i] === n).length / navRef.length, `original ${navRef.join(' / ')} · nosso ${ui.nav.join(' / ')}`);
    di('Alternar tema claro/escuro', ui.theme.before !== ui.theme.after ? 1 : 0, `tema ${ui.theme.before} → ${ui.theme.after}`);
    design.score = Math.round((design.items.reduce((a, d) => a + d.score, 0) / design.items.length) * 100);
    const visual = Math.round(screensAvg * 0.75 + design.score * 0.25);

    log('testando funções (inclui renderizar vídeos de verdade)…');
    const ctx = { demo, func, ui, ref, live: LIVE, skipRender: SKIP_RENDER, tmp, log };
    const features = [];
    for (const f of FEATURES) {
      let res;
      try {
        res = await f.check(ctx);
      } catch (e) {
        res = { status: 'falha', evidence: 'erro: ' + e.message };
      }
      const value = res.status === 'ok' ? 1 : res.status === 'parcial' ? (res.value ?? 0.6) : 0;
      features.push({ area: f.area, name: f.name, weight: f.weight, status: res.status, value, evidence: res.evidence });
      log(`  [${res.status}] ${f.area} · ${f.name}`);
    }
    const tw = features.reduce((a, f) => a + f.weight, 0);
    const functional = Math.round((features.reduce((a, f) => a + f.weight * f.value, 0) / tw) * 100);
    const overall = Math.round(functional * 0.6 + visual * 0.4);
    const r = { at: new Date().toISOString(), live: LIVE, refSource: ref.source, overall, functional, visual, screensAvg, screens, design, features };
    writeReport(r);
    log(`NOTA GERAL ${overall}/100 · funções ${functional} · aparência ${visual}`);
    log(`relatório: ${path.join(REPORT, 'index.html')}  (ou http://127.0.0.1:4777/supervisor/ com o app aberto)`);
  } finally {
    await browser?.close().catch(() => {});
    for (const a of apps) a.child.kill();
    upd.server.close();
    await new Promise((r) => setTimeout(r, 500));
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

main().catch((e) => {
  console.error('[supervisor] falhou:', e);
  process.exit(1);
});
