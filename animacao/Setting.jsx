// Cenário do modo "story": utilidades de camadas, partículas de ambiente,
// relâmpagos, gradação de cor, granulação e vinheta.
import { useMemo } from 'react';
import { random } from 'remotion';

// SVG vindo da IA: remove scripts, handlers e referências externas.
const cache = new Map();
export function sanitizeSvg(svg) {
  if (typeof svg !== 'string' || !svg.trim()) return '';
  if (cache.has(svg)) return cache.get(svg);
  const out = svg
    .replace(/<\s*(script|foreignObject|iframe|object|embed|style)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("|')\s*(?!#)[^"']*\2/gi, '')
    .replace(/url\(\s*['"]?\s*(?!#)[^)]*\)/gi, 'none');
  if (cache.size > 500) cache.clear();
  cache.set(svg, out);
  return out;
}

// Profundidade (0 = céu, 1 = primeiro plano) -> fator de paralaxe.
// O elenco fica no plano 0.75 (paralaxe 1). Camadas com depth > 0.8 ficam à frente do elenco.
export const STAGE_DEPTH = 0.75;
export const FRONT_DEPTH = 0.8;
export const parallax = (d) => (d <= STAGE_DEPTH ? 0.06 + 0.94 * (d / STAGE_DEPTH) : 1 + (d - STAGE_DEPTH) * 1.7);

const rnd = (seed, i, k) => random(`${seed}-${i}-${k}`);

// ---------- estrelas (camada do céu, estática) ----------
export function starsSvg(seed) {
  let s = '';
  for (let i = 0; i < 170; i++) {
    const x = rnd(seed, i, 'sx') * 2100 - 90;
    const y = rnd(seed, i, 'sy') ** 1.6 * 700 - 40;
    const r = 0.8 + rnd(seed, i, 'sr') ** 4 * 2.6;
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#fff" opacity="${(0.35 + rnd(seed, i, 'so') * 0.65).toFixed(2)}"/>`;
  }
  return s;
}

// ---------- relâmpago ----------
export function strikesFor(seed, frames, fps, fx) {
  if (!fx?.includes('lightning')) return [];
  const n = frames / fps > 5 ? 2 : 1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const at = Math.round(frames * (0.12 + (i + rnd(seed, i, 'lt')) * (0.7 / n)));
    out.push({ at, x: 300 + rnd(seed, i, 'lx') * 1320 });
  }
  return out;
}
const FLASH = [0.95, 0.35, 0.8, 0.55, 0.3, 0.18, 0.1, 0.05, 0.02];
export function flashAt(frame, strikes, fx) {
  let f = 0;
  for (const s of strikes) { const k = frame - s.at; if (k >= 0 && k < FLASH.length) f = Math.max(f, FLASH[k]); }
  if (fx?.includes('flash') && frame < 10) f = Math.max(f, 1 - frame / 10);
  return f;
}
export function boltPath(seed, x0) {
  let x = x0; let y = -20; let d = `M${x.toFixed(0)},${y}`;
  let i = 0;
  while (y < 620) { y += 40 + rnd(seed, i, 'by') * 50; x += (rnd(seed, i, 'bx') - 0.5) * 90; d += ` L${x.toFixed(0)},${y.toFixed(0)}`; i++; }
  let br = ''; // galho
  let bx = x0 + 20; let by = 120;
  br = `M${bx},${by}`;
  for (let j = 0; j < 5; j++) { by += 45; bx += 25 + rnd(seed, j, 'bb') * 40; br += ` L${bx.toFixed(0)},${by.toFixed(0)}`; }
  return { d, br };
}

// ---------- partículas de ambiente (espaço de tela) ----------
// pan = deslocamento horizontal da câmera em px de tela (para paralaxe leve).
export const Ambient = ({ kind, seed, t, W, H, u, pan, light, slow }) => {
  const items = useMemo(() => {
    const n = { rain: 190, snow: 150, dust: 70, fireflies: 28, embers: 60, fog: 7 }[kind] || 0;
    return Array.from({ length: n }, (_, i) => ({
      x: rnd(seed, i, 'x'), y: rnd(seed, i, 'y'), a: rnd(seed, i, 'a'), b: rnd(seed, i, 'b'), c: rnd(seed, i, 'c'),
    }));
  }, [kind, seed]);
  if (!items.length) return null;
  const sp = slow ? 0.3 : 1;
  const wrap = (v) => ((v % 1) + 1) % 1;
  if (kind === 'rain') {
    let far = ''; let near = '';
    items.forEach((p, i) => {
      const isNear = p.c > 0.72;
      const v = (isNear ? 2.6 : 1.7) + p.a * 0.6;
      const yy = wrap(p.y + t * v * sp) * 1.25 - 0.12;
      const xx = wrap(p.x + yy * 0.16 - pan * (isNear ? 0.0009 : 0.0004) / Math.max(1, W / 1000));
      const len = (isNear ? 0.07 : 0.035) * H;
      const seg = `M${(xx * W).toFixed(1)},${(yy * H).toFixed(1)} l${(len * 0.16).toFixed(1)},${len.toFixed(1)}`;
      if (isNear) near += seg; else far += seg;
    });
    return (
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
        <path d={far} stroke="rgba(190,210,235,0.28)" strokeWidth={1.3 * u} strokeLinecap="round" />
        <path d={near} stroke="rgba(210,225,245,0.42)" strokeWidth={2.6 * u} strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'snow') {
    let d = '';
    items.forEach((p) => {
      const yy = wrap(p.y + t * (0.05 + p.a * 0.08) * sp) * 1.1 - 0.05;
      const xx = wrap(p.x + 0.02 * Math.sin(t * (0.6 + p.b) + p.c * 6) - pan * 0.0005 / Math.max(1, W / 1000));
      const r = (1.5 + p.c * 4) * u;
      const X = xx * W; const Y = yy * H;
      d += `M${(X - r).toFixed(1)},${Y.toFixed(1)}a${r.toFixed(1)},${r.toFixed(1)} 0 1,0 ${(2 * r).toFixed(1)},0a${r.toFixed(1)},${r.toFixed(1)} 0 1,0 ${(-2 * r).toFixed(1)},0`;
    });
    return <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}><path d={d} fill="rgba(255,255,255,0.85)" /></svg>;
  }
  if (kind === 'dust' || kind === 'fireflies' || kind === 'embers') {
    const col = kind === 'embers' ? '#ffb057' : kind === 'fireflies' ? '#e8ff8a' : light || '#ffe3b0';
    return (
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <radialGradient id={`amb${seed}`}><stop offset="0" stopColor={col} stopOpacity="1" /><stop offset="0.35" stopColor={col} stopOpacity="0.35" /><stop offset="1" stopColor={col} stopOpacity="0" /></radialGradient>
        </defs>
        {items.map((p, i) => {
          let X; let Y; let r; let o;
          if (kind === 'dust') {
            X = wrap(p.x + 0.015 * Math.sin(t * 0.3 * sp + p.a * 6) + t * 0.004 * sp - pan * 0.0003 / Math.max(1, W / 1000));
            Y = wrap(p.y + 0.02 * Math.sin(t * 0.25 * sp + p.b * 6) - t * 0.003 * sp);
            r = (2 + p.c * 5) * u; o = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * (0.8 + p.a) + p.b * 6));
          } else if (kind === 'fireflies') {
            X = wrap(p.x + 0.04 * Math.sin(t * 0.4 * sp + p.a * 6)); Y = 0.35 + p.y * 0.6 + 0.04 * Math.sin(t * 0.5 * sp + p.b * 6);
            r = (7 + p.c * 8) * u; o = Math.max(0, Math.sin(t * (0.9 + p.a) + p.b * 6)) ** 2;
          } else {
            Y = 1.05 - wrap(p.y + t * (0.06 + p.a * 0.1) * sp) * 1.1; X = wrap(p.x + 0.03 * Math.sin(t * 1.2 + p.b * 6) + (1 - Y) * 0.05);
            r = (3 + p.c * 5) * u; o = (0.5 + 0.5 * Math.sin(t * 9 + p.a * 20)) * Math.min(1, Y * 1.5);
          }
          return <circle key={i} cx={X * W} cy={Y * H} r={r} fill={`url(#amb${seed})`} opacity={o} />;
        })}
      </svg>
    );
  }
  if (kind === 'fog') {
    return (
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {items.map((p, i) => {
          const w = (0.7 + p.a * 0.6) * W;
          const X = wrap(p.x + t * (0.008 + p.b * 0.012) - pan * 0.0002) * (W + w) - w;
          const Y = (0.45 + p.y * 0.5) * H;
          return (
            <div key={i} style={{ position: 'absolute', left: X, top: Y - w * 0.18, width: w, height: w * 0.36, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(200,210,225,0.22), rgba(200,210,225,0))' }} />
          );
        })}
      </div>
    );
  }
  return null;
};

// Granulação de filme: textura gerada uma vez, deslocada a cada quadro.
const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 1.6 -0.3"/></filter><rect width="240" height="240" filter="url(#n)"/></svg>')}")`;
export const Grain = ({ frame, seed }) => (
  <div style={{ position: 'absolute', inset: 0, backgroundImage: GRAIN, backgroundPosition: `${Math.floor(random(`g${seed}-${frame}`) * 240)}px ${Math.floor(random(`h${seed}-${frame}`) * 240)}px`, opacity: 0.16, mixBlendMode: 'overlay', pointerEvents: 'none' }} />
);

// Gradação de cor por camadas de mistura (barato: sem filtros).
export const Grade = ({ grade }) => {
  const L = (style) => <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...style }} />;
  switch (grade) {
    case 'warm': return L({ background: '#ff9440', mixBlendMode: 'soft-light', opacity: 0.45 });
    case 'cool': return L({ background: '#2f6bff', mixBlendMode: 'soft-light', opacity: 0.45 });
    case 'teal_orange': return (<>
      {L({ background: 'radial-gradient(ellipse at 50% 45%, #ff9a4a 0%, #ff9a4a 22%, #0d6b78 75%)', mixBlendMode: 'soft-light', opacity: 0.55 })}
    </>);
    case 'noir': return (<>
      {L({ background: '#808080', mixBlendMode: 'saturation' })}
      {L({ background: '#000', mixBlendMode: 'soft-light', opacity: 0.35 })}
    </>);
    case 'sepia': return (<>
      {L({ background: '#808080', mixBlendMode: 'saturation' })}
      {L({ background: '#8a5a2b', mixBlendMode: 'color', opacity: 0.5 })}
    </>);
    case 'vivid': return L({ background: '#7a3cff', mixBlendMode: 'soft-light', opacity: 0.18 });
    default: return null;
  }
};
