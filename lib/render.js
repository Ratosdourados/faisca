// Montagem do vídeo com ffmpeg: uma cena por trecho narrado, com fundo
// (foto com movimento, gradiente ou cor sólida), filtros do estilo, título
// da cena, legendas sincronizadas com a fala e transições suaves.
import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg } from './ff.js';
import { FONTS } from './styles.js';

const FPS = 30;

// Aceita "16:9", "9:16" ou uma resolução "LxA" (ex.: 1280x720).
export function dims(format) {
  const m = /^(\d{3,4})x(\d{3,4})$/.exec(String(format || ''));
  if (m) {
    const W = Math.min(3840, Math.max(320, Math.round(+m[1] / 4) * 4));
    const H = Math.min(3840, Math.max(320, Math.round(+m[2] / 4) * 4));
    return { W, H };
  }
  return format === '9:16' ? { W: 1080, H: 1920 } : { W: 1920, H: 1080 };
}

const hex = (c, a) => '0x' + String(c).replace('#', '').toUpperCase() + (a !== undefined ? `@${a}` : '');
const fontPath = (f) => (FONTS[f] || FONTS.arialbd).replace(/:/g, '\\:');
const even = (n) => Math.round(n / 2) * 2;
// Borda que contrasta com a cor do texto (texto escuro → borda clara).
function outline(c) {
  const n = parseInt(String(c).replace('#', ''), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.45 ? '0xFFFFFF' : '0x000000';
}

function wrap(text, maxChars) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.join('\n');
}

// Divide a narração em legendas e distribui o tempo pelo tamanho de cada trecho.
export function captionChunks(narration, perChunk, total) {
  const words = narration.split(/\s+/).filter(Boolean);
  const chunks = [];
  for (let i = 0; i < words.length; ) {
    let n = perChunk;
    // Quebra antes se houver pontuação forte no meio do trecho.
    for (let j = i; j < Math.min(i + perChunk, words.length); j++) {
      if (/[.!?;:]$/.test(words[j])) {
        n = j - i + 1;
        break;
      }
    }
    chunks.push(words.slice(i, i + n).join(' '));
    i += n;
  }
  const weight = (s) => s.length + 4;
  const sum = chunks.reduce((a, c) => a + weight(c), 0) || 1;
  const speechTime = Math.max(0.5, total - 0.35); // 0.35s de respiro no fim do áudio
  let t = 0;
  return chunks.map((text) => {
    const d = (weight(text) / sum) * speechTime;
    const c = { text, start: t, end: t + d };
    t += d;
    return c;
  });
}

function drawtext({ file, font, size, color, x, y, box, border, enable }) {
  const parts = [
    `fontfile='${fontPath(font)}'`,
    `textfile='${file}'`,
    `expansion=none`,
    `fontsize=${size}`,
    `fontcolor=${color}`,
    `x=${x}`,
    `y=${y}`,
    `text_align=C`,
    `line_spacing=${Math.round(size * 0.18)}`,
  ];
  if (box) parts.push('box=1', `boxcolor=${box}`, `boxborderw=${Math.round(size * 0.3)}`);
  if (border) parts.push(`borderw=${Math.max(2, Math.round(size / 16))}`, `bordercolor=${border}`);
  if (enable) parts.push(`enable='${enable}'`);
  return 'drawtext=' + parts.join(':');
}

// Filtros de cor feitos com tabelas YUV (muito mais rápidos que filtros RGB).
function colorFilter(filter, W, H) {
  switch (filter) {
    case 'sepia': return ['lutyuv=y=val*0.92+10:u=112:v=142'];
    case 'mono': return ['lutyuv=y=(val-128)*1.15+128:u=128:v=128'];
    case 'pixel': return [`scale=${even(W / 5)}:${even(H / 5)}:flags=neighbor`, `scale=${W}:${H}:flags=neighbor`];
    case 'warm': return ['lutyuv=u=val-7:v=val+9'];
    case 'cool': return ['lutyuv=u=val+9:v=val-5'];
    case 'contrast': return ['lutyuv=y=(val-128)*1.18+128:u=(val-128)*1.25+128:v=(val-128)*1.25+128'];
    default: return [];
  }
}

// Fundo feito de trechos (vídeos e fotos), em partes iguais da cena.
// Devolve os filtros que terminam em [bg], já em W×H.
function mediaGraph({ media, inputs, D, index, style, W, H }) {
  const seg = D / media.length;
  const parts = media.map((m, k) => {
    const len = seg + (k === media.length - 1 ? 0.4 : 0);
    // todos os trechos na mesma faixa e matriz de cor (cada clipe e cada jpg traz a sua)
    const end = `scale=out_range=tv:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709,setsar=1,settb=1/${FPS},setpts=N[s${k}]`;
    if (m.type === 'video') {
      inputs.push('-stream_loop', '-1', '-t', (len + 0.2).toFixed(3), '-i', m.file);
      return `[${k}:v]fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W}:${H},trim=end_frame=${Math.round(len * FPS)},lutyuv=y=val*0.94,${end}`;
    }
    inputs.push('-i', m.file);
    const n = Math.max(1, Math.round(len * FPS));
    const w = even(W * 0.7), h = even(H * 0.7);
    const pan = style.motion === 'pan';
    const z = pan ? '1.15' : (index + k) % 2 ? `1.15-0.15*on/${n}` : `1+0.15*on/${n}`;
    const x = pan ? ((index + k) % 2 ? `(iw-iw/zoom)*(1-on/${n})` : `(iw-iw/zoom)*on/${n}`) : 'iw/2-(iw/zoom/2)';
    return `[${k}:v]scale=${even(w * 1.5)}:${even(h * 1.5)}:force_original_aspect_ratio=increase,crop=${even(w * 1.5)}:${even(h * 1.5)},zoompan=z='${z}':x='${x}':y='ih/2-(ih/zoom/2)':d=${n}:s=${w}x${h}:fps=${FPS},scale=${W}:${H}:flags=bicubic,lutyuv=y=val*0.86,${end}`;
  });
  return parts.join(';\n') + ';\n' + media.map((_, k) => `[s${k}]`).join('') + `concat=n=${media.length}:v=1:a=0[bg];\n`;
}

// Renderiza uma cena. scene = { audio, duration, narration, onScreen, image?, media?: [{type, file}] }
export async function renderScene({ dir, index, scene, style, format }) {
  const { W, H } = dims(format);
  const D = scene.duration;
  const frames = Math.max(1, Math.ceil(D * FPS));
  const tag = String(index).padStart(3, '0');
  const out = path.join(dir, `scene_${tag}.mp4`);
  const inputs = [];
  const chain = [];

  // O fundo é processado em meia resolução (BW×BH) e depois ampliado;
  // o texto é desenhado em resolução cheia, então continua nítido.
  // Com vídeos no fundo, tudo é feito em resolução cheia.
  const media = (scene.media || []).filter((m) => m.file && fs.existsSync(m.file));
  const BW = media.length ? W : even(W / 2);
  const BH = media.length ? H : even(H / 2);
  let pre = '';
  if (media.length) {
    pre = mediaGraph({ media, inputs, D, index, style, W, H });
  } else if (scene.image && fs.existsSync(scene.image)) {
    inputs.push('-i', scene.image);
    const SW = even(BW * 1.6);
    const SH = even(BH * 1.6);
    let z = '1';
    let x = 'iw/2-(iw/zoom/2)';
    const y = 'ih/2-(ih/zoom/2)';
    if (style.motion === 'zoom' || style.motion === 'stop') z = index % 2 ? `1.18-0.18*on/${frames}` : `1+0.18*on/${frames}`;
    if (style.motion === 'pan') {
      z = '1.15';
      x = index % 2 ? `(iw-iw/zoom)*(1-on/${frames})` : `(iw-iw/zoom)*on/${frames}`;
    }
    chain.push(
      `scale=${SW}:${SH}:force_original_aspect_ratio=increase`,
      `crop=${SW}:${SH}`,
      `zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${BW}x${BH}:fps=${FPS}`,
      'setsar=1',
      // escurece a foto para a legenda ficar legível
      'lutyuv=y=val*0.62',
    );
  } else if (style.bgType === 'solid') {
    inputs.push('-f', 'lavfi', '-i', `color=c=${hex(style.bgColors[0])}:s=${BW}x${BH}:r=${FPS}:d=${D.toFixed(3)}`);
  } else {
    // Gradiente é suave: gerar em baixa resolução e ampliar.
    inputs.push('-f', 'lavfi', '-i', `gradients=s=${even(W / 4)}x${even(H / 4)}:c0=${hex(style.bgColors[0])}:c1=${hex(style.bgColors[1])}:speed=0.015:rate=${FPS}:duration=${D.toFixed(3)}:seed=${index * 7 + 1}`);
    chain.push(`scale=${BW}:${BH}:flags=bicubic`, 'setsar=1');
  }
  const audioIn = inputs.filter((x) => x === '-i').length;
  inputs.push('-i', scene.audio);

  chain.push('format=yuv420p', ...colorFilter(style.filter, BW, BH));
  if (style.grain) chain.push('noise=c0s=12:c0f=t');
  if (style.vignette) chain.push('vignette=PI/4.5');
  chain.push(`scale=${W}:${H}:flags=${style.filter === 'pixel' ? 'neighbor' : 'bicubic'}`, 'setsar=1');
  // "Quadro a quadro": fundo a 8 quadros/s, como stop-motion.
  if (style.motion === 'stop') chain.push('fps=8', `fps=${FPS}`);

  // Tamanhos do estilo são definidos para 1080p; escala para outras resoluções.
  const scale = (Math.min(W, H) / 1080) * (H > W ? 0.85 : 1);
  const capSize = Math.max(14, Math.round(style.captionSize * scale));
  const maxChars = Math.max(10, Math.floor((W * 0.84) / (capSize * 0.56)));
  const textColor = hex(style.textColor);
  const box = style.boxColor && style.boxColor !== 'none' ? hex(style.boxColor, 0.62) : null;
  const border = box ? null : outline(style.textColor);

  if (style.headline && scene.onScreen) {
    const hSize = Math.round(capSize * 0.8);
    const hf = `h_${tag}.txt`;
    const t = style.uppercase ? scene.onScreen.toUpperCase() : scene.onScreen;
    fs.writeFileSync(path.join(dir, hf), wrap(t, Math.floor((W * 0.86) / (hSize * 0.56))), 'utf8');
    const hy = style.captionPos === 'top' ? `h-text_h-${Math.round(H * 0.1)}` : `${Math.round(H * 0.09)}`;
    chain.push(drawtext({ file: hf, font: style.font, size: hSize, color: hex(style.accentColor), x: '(w-text_w)/2', y: hy, border: outline(style.accentColor), enable: `between(t,0.15,${Math.max(0.3, D - 0.2).toFixed(2)})` }));
  }

  const chunks = captionChunks(scene.narration, style.wordsPerCaption, D);
  chunks.forEach((c, i) => {
    const cf = `c_${tag}_${i}.txt`;
    const t = style.uppercase ? c.text.toUpperCase() : c.text;
    fs.writeFileSync(path.join(dir, cf), wrap(t, maxChars), 'utf8');
    const y = style.captionPos === 'bottom' ? `h-text_h-${Math.round(H * 0.11)}` : style.captionPos === 'top' ? `${Math.round(H * 0.14)}` : '(h-text_h)/2';
    chain.push(drawtext({ file: cf, font: style.font, size: capSize, color: textColor, x: '(w-text_w)/2', y, box, border, enable: `between(t,${c.start.toFixed(3)},${c.end.toFixed(3)})` }));
  });

  const fade = Math.min(0.3, D / 4);
  chain.push(`fade=t=in:st=0:d=${fade.toFixed(2)}`, `fade=t=out:st=${(D - fade).toFixed(3)}:d=${fade.toFixed(2)}`, 'format=yuv420p');

  const fg = `${pre}${pre ? '[bg]' : '[0:v]'}${chain.join(',')}[v]`;
  const fgFile = `fg_${tag}.txt`;
  fs.writeFileSync(path.join(dir, fgFile), fg, 'utf8');

  await ffmpeg(
    [
      ...inputs,
      '-/filter_complex', fgFile,
      '-map', '[v]', '-map', `${audioIn}:a`,
      '-t', D.toFixed(3),
      '-r', String(FPS),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-chroma_sample_location', 'left',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2',
      `scene_${tag}.mp4`,
    ],
    { cwd: dir },
  );
  return out;
}

export async function concatScenes(dir, sceneFiles, outFile) {
  const list = path.join(dir, 'concat.txt');
  fs.writeFileSync(list, sceneFiles.map((f) => `file '${path.basename(f)}'`).join('\n'), 'utf8');
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-c', 'copy', '-movflags', '+faststart', path.basename(outFile)], { cwd: dir });
  return outFile;
}

export async function renderThumbnail({ dir, text, style, image }) {
  const W = 1280;
  const H = 720;
  const inputs = [];
  const chain = [];
  if (image && fs.existsSync(image)) {
    inputs.push('-i', image);
    chain.push(`scale=${W}:${H}:force_original_aspect_ratio=increase`, `crop=${W}:${H}`, 'setsar=1', 'eq=contrast=1.15:saturation=1.3');
    chain.push(...colorFilter(style.filter === 'pixel' ? 'none' : style.filter, W, H));
    // faixa escura à esquerda para o texto
    chain.push(`drawbox=x=0:y=0:w=${Math.round(W * 0.62)}:h=ih:color=black@0.45:t=fill`);
  } else {
    inputs.push('-f', 'lavfi', '-i', `gradients=s=${W}x${H}:c0=${hex(style.bgColors[0])}:c1=${hex(style.bgColors[1])}:duration=1:seed=3`);
    chain.push(...colorFilter(style.filter, W, H));
  }
  if (style.vignette) chain.push('vignette=PI/4');
  const t = (text || '').toUpperCase();
  const size = t.length > 22 ? 104 : 128;
  fs.writeFileSync(path.join(dir, 'thumb_text.txt'), wrap(t, Math.floor((W * 0.58) / (size * 0.55))), 'utf8');
  chain.push(
    [
      'drawtext=' + [
        `fontfile='${fontPath(style.font === 'consola' ? 'impact' : style.font)}'`,
        `textfile='thumb_text.txt'`,
        'expansion=none',
        `fontsize=${size}`,
        `fontcolor=${hex(style.accentColor)}`,
        `x=${Math.round(W * 0.05)}`,
        'y=(h-text_h)/2',
        `line_spacing=${Math.round(size * 0.1)}`,
        'borderw=9',
        `bordercolor=${outline(style.accentColor)}`,
        'shadowx=6',
        'shadowy=6',
        'shadowcolor=0x000000@0.6',
      ].join(':'),
    ].join(''),
  );
  fs.writeFileSync(path.join(dir, 'fg_thumb.txt'), `[0:v]${chain.join(',')}[v]`, 'utf8');
  await ffmpeg([...inputs, '-/filter_complex', 'fg_thumb.txt', '-map', '[v]', '-frames:v', '1', '-q:v', '3', 'thumbnail.jpg'], { cwd: dir });
  return path.join(dir, 'thumbnail.jpg');
}

// "Trocar thumb": converte qualquer imagem enviada para JPG 1280×720 (< 2 MB).
export async function importThumbnail(src, outJpg) {
  await ffmpeg(['-i', src, '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1', '-frames:v', '1', '-q:v', '3', outJpg]);
  return outJpg;
}

// Prévia animada de um estilo: 3 s, 640×360, sem áudio.
export async function renderStylePreview({ dir, style, silentWav, media = null, format = '640x360' }) {
  const scene = {
    audio: silentWav,
    duration: 3,
    narration: 'Assim fica a legenda do seu vídeo neste estilo',
    onScreen: style.name,
    image: null,
    media,
  };
  const s = { ...style, bgType: style.bgType === 'stock' && !media ? 'gradient' : style.bgType };
  await renderScene({ dir, index: 0, scene, style: s, format });
  const out = path.join(dir, 'preview.mp4');
  fs.renameSync(path.join(dir, 'scene_000.mp4'), out);
  return out;
}
