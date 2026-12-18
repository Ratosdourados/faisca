// Grava uma animação HTML (que expõe window.renderAt(t) e window.LOOP) como MP4 1080x1920.
// Uso: node animacoes/render-mp4.mjs animacoes/lego-pelo-dia-de-hoje.html [fps]
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';

const html = path.resolve(process.argv[2]);
const fps = Number(process.argv[3] || 30);
const out = html.replace(/\.html$/, '.mp4');
const dir = html.replace(/\.html$/, '_frames');
rmSync(dir, {recursive: true, force: true}); mkdirSync(dir, {recursive: true});

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({viewport: {width: 1080, height: 1920}, deviceScaleFactor: 1});
await page.goto(pathToFileURL(html).href + '?t=0');
await page.waitForFunction(() => typeof window.renderAt === 'function', null, {timeout: 60000});
const info = await page.evaluate(() => {
  const gl = document.querySelector('canvas').getContext('webgl2'); const e = gl.getExtension('WEBGL_debug_renderer_info');
  return {loop: window.LOOP, gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'};
});
console.log('GPU:', info.gpu, '| duração:', info.loop.toFixed(2), 's');
const stage = page.locator('#stage');
const n = Math.round(info.loop * fps);
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  await page.evaluate(t => window.renderAt(t), i / fps);
  writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), await stage.screenshot({type: 'jpeg', quality: 93}));
  if (i % 60 === 0) console.log(`quadro ${i}/${n}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await browser.close();
// áudio: <nome>.mix.wav (voz + música), se existir
const mix = html.replace(/\.html$/, '.mix.wav');
const audio = existsSync(mix) ? ['-i', mix, '-c:a', 'aac', '-b:a', '192k', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', '-shortest'] : [];
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), ...audio,
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', out], {stdio: 'inherit'});
rmSync(dir, {recursive: true, force: true});
console.log('pronto:', out);
