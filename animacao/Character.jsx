// Rig de personagem (silhueta) para o modo "story".
// Esqueleto fixo (caixa local 200x400, pés em y=400): pescoço (100,110),
// ombros L (78,128) / R (122,128), quadris L (88,250) / R (112,250).
// Cada parte é um fragmento SVG desenhado com o pivô em (0,0):
//   head  -> pivô no pescoço, cabeça para cima (centro ~ (0,-40))
//   torso -> pivô no pescoço, desce ~140 até os quadris
//   armL/armR -> pivô no ombro, braço pendurado em +y (~120)
//   legL/legR -> pivô no quadril, perna em +y (~150) até o pé
// O personagem é desenhado olhando para a DIREITA (+x); facing 'left' espelha.
import { sanitizeSvg } from './Setting.jsx';

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const LEG = 150;
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const legDrop = (a) => LEG * (1 - Math.cos(Math.min(85, Math.abs(a)) * D2R));

// ---------- poses ----------
export const REST = { lift: 0, dy: 0, lean: 0, head: 0, armL: 5, armR: -4, legL: 0, legR: 0, legLs: 1, legRs: 1, torsoS: 1, rot: 0, jx: 0 };
const KEYS = Object.keys(REST);
const P = (o) => ({ ...REST, ...o });

export const ACTIONS = ['idle', 'walk', 'run', 'talk', 'point', 'jump', 'sit', 'fall', 'cower', 'celebrate'];
export const MOVING = { walk: 1, run: 1 };
// Velocidade natural (px do mundo por segundo, escala 1) e amplitude da passada.
export const GAIT = { walk: { speed: 235, amp: 26 }, run: { speed: 640, amp: 40 } };
export const cycleLen = (action, s) => 2 * 2 * LEG * s * Math.sin(GAIT[action].amp * D2R);

const breathe = (g, seed) => Math.sin(TAU * 0.23 * g + seed);

function basePose(action, t, g, phase, seed) {
  const b = breathe(g, seed);
  const idle = P({ armL: 5 + 2 * b, armR: -3 - 2 * b, torsoS: 1 + 0.012 * b, head: 1.5 * Math.sin(TAU * 0.11 * g + seed), lean: 1 + 0.8 * b });
  switch (action) {
    case 'walk': {
      const w = phase; const a = GAIT.walk.amp * Math.sin(w); const c = Math.cos(w);
      return P({ legL: a, legR: -a, legLs: 1 - 0.1 * Math.max(0, c), legRs: 1 - 0.1 * Math.max(0, -c), armL: -22 * Math.sin(w), armR: 22 * Math.sin(w) - 2, lean: 5, head: 2 + 1.5 * Math.sin(2 * w), dy: legDrop(a) });
    }
    case 'run': {
      const w = phase; const a = GAIT.run.amp * Math.sin(w); const c = Math.cos(w);
      return P({ legL: a + 6, legR: -a + 6, legLs: 1 - 0.22 * Math.max(0, c), legRs: 1 - 0.22 * Math.max(0, -c), armL: -48 * Math.sin(w) + 14, armR: 48 * Math.sin(w) + 14, lean: 13, head: 5, dy: legDrop(a) * 0.8, lift: 10 * Math.abs(c) });
    }
    case 'talk': return idle; // o gesto da fala entra como camada extra (speaking)
    case 'point': {
      const k = smooth(t / 0.45);
      return { ...idle, armR: lerp(idle.armR, 86 + 1.5 * Math.sin(g * 7), k), lean: idle.lean + 3 * k, head: idle.head - 4 * k, armL: lerp(idle.armL, 10, k) };
    }
    case 'jump': {
      const u = t % 2.4;
      if (u < 0.35) { const c = smooth(u / 0.35); return P({ dy: 40 * c, legL: 41 * c, legR: -10 * c, lean: 12 * c, armL: -30 * c, armR: -26 * c, head: 4 * c }); }
      if (u < 1.05) { const p = (u - 0.35) / 0.7; return P({ lift: 175 * 4 * p * (1 - p), armL: 150 + 10 * Math.sin(p * 6), armR: 160 - 10 * Math.sin(p * 6), legL: 26, legR: -14, legLs: 0.86, legRs: 0.9, lean: -4, head: -8 }); }
      if (u < 1.4) { const c = 1 - smooth((u - 1.05) / 0.35); return { ...P({ dy: 34 * c, legL: 38 * c, legR: -10 * c, lean: 10 * c, armL: 30 * c, armR: 24 * c }), torsoS: 1 - 0.04 * c }; }
      return idle;
    }
    case 'sit': return P({ dy: 136, legL: 84, legR: 78, legLs: 0.97, lean: -7 + 0.8 * b, armL: -38, armR: -22 + 2 * b, head: 2 + 1.5 * Math.sin(TAU * 0.11 * g + seed), torsoS: 1 + 0.012 * b });
    case 'fall': {
      const fallT = 0.7;
      if (t < fallT) {
        const k = (t / fallT) ** 2;
        return P({ rot: -86 * k, armL: 120 + 40 * Math.sin(t * 16), armR: 140 + 30 * Math.sin(t * 13 + 1), legL: 18 + 14 * k, legR: 38 * k, head: -14 * k, lean: -6 * k });
      }
      const s = t - fallT;
      return P({ rot: -86 + 5 * Math.exp(-s * 7) * Math.sin(s * 26), armL: 150, armR: 165, legL: 22, legR: 8, head: -10 + 3 * Math.exp(-s * 5) * Math.sin(s * 20), torsoS: 1 + 0.01 * b });
    }
    case 'cower':
      return P({ dy: 20, lean: 28, head: 22 + 1.6 * Math.sin(g * 33), armL: 150, armR: 140, legL: 30, legR: -12, torsoS: 0.95, jx: 1.3 * Math.sin(g * 41) });
    case 'celebrate':
      return P({ armL: 152 + 16 * Math.sin(TAU * 2.2 * g), armR: 162 + 16 * Math.sin(TAU * 2.2 * g + 1.5), lift: 26 * Math.abs(Math.sin(TAU * 1.1 * g)), head: -10, lean: -5, legL: 6 * Math.sin(TAU * 2.2 * g), legR: -6 * Math.sin(TAU * 2.2 * g) });
    default: return idle;
  }
}

// Camada de fala: cabeça acompanha o ritmo e a mão da frente gesticula.
function speakLayer(pose, action, g, seed) {
  const o = { ...pose };
  o.head += 3.5 * Math.sin(TAU * 2.2 * g + seed) + 1.5 * Math.sin(TAU * 0.8 * g);
  o.lean += 2 * Math.sin(TAU * 0.35 * g + seed);
  const gest = Math.max(0, 22 + 20 * Math.sin(TAU * 0.5 * g + seed) + 10 * Math.sin(TAU * 1.3 * g));
  if (action === 'point') o.armL += gest * 0.6;
  else if (action === 'idle' || action === 'talk' || action === 'sit') o.armR += gest;
  return o;
}

const mix = (a, b, k) => { const o = {}; for (const key of KEYS) o[key] = lerp(a[key], b[key], k); return o; };

// ---------- linha do tempo do personagem ----------
// Segmentos: [{t0, t1, action, x0, x1, face}] em segundos e px do mundo.
export function buildTimeline(c, dur) {
  const s = c.scale;
  const X = c.x * 1920;
  const face0 = c.facing === 'left' ? -1 : 1;
  const segs = [];
  let t = 0; let x = X; let face = face0;
  const off = (side) => (side === 'left' ? -260 * s : 1920 + 260 * s);
  if (c.enter === 'left' || c.enter === 'right') {
    const sx = off(c.enter);
    const d = Math.abs(X - sx);
    const run = d / (GAIT.walk.speed * s) > dur * 0.45;
    const sp = (run ? GAIT.run.speed : GAIT.walk.speed) * s;
    const len = Math.min(dur * 0.45, d / sp);
    segs.push({ t0: 0, t1: len, action: run ? 'run' : 'walk', x0: sx, x1: X, face: X >= sx ? 1 : -1 });
    t = len; face = X >= sx ? 1 : -1;
    if (c.facing) face = face0;
  }
  let exitLen = 0; let exitX = 0;
  if (c.exit === 'left' || c.exit === 'right') exitLen = Math.min(dur * 0.4, 2.4);
  const endMain = dur - exitLen;
  const beats = (Array.isArray(c.beats) && c.beats.length ? c.beats : [{ at: 0, action: c.action }])
    .map((b) => ({ ...b, at: clamp01(Number(b.at) || 0) * dur }))
    .sort((a, b) => a.at - b.at);
  beats[0].at = 0;
  beats.forEach((b, i) => {
    const a0 = Math.max(t, b.at);
    const a1 = i < beats.length - 1 ? Math.max(a0, Math.min(endMain, beats[i + 1].at)) : endMain;
    if (a1 - a0 <= 0.01) return;
    const action = ACTIONS.includes(b.action) ? b.action : 'idle';
    if (b.facing) face = b.facing === 'left' ? -1 : 1;
    let moving = !!MOVING[action];
    if (moving && typeof b.toX === 'number' && Math.abs(b.toX * 1920 - x) < 24) moving = false;
    if (moving) {
      const sp = GAIT[action].speed * s;
      let target;
      if (typeof b.toX === 'number') target = b.toX * 1920;
      else {
        const room = face > 0 ? 1920 * 0.93 - x : x - 1920 * 0.07;
        if (room < 160 * s) face = -face;
        const room2 = face > 0 ? 1920 * 0.93 - x : x - 1920 * 0.07;
        target = x + face * Math.max(0, Math.min(sp * (a1 - a0), room2));
      }
      const d = Math.abs(target - x);
      const len = Math.min(a1 - a0, Math.max(0.3, d / sp));
      if (d > 1) face = target > x ? 1 : -1;
      segs.push({ t0: a0, t1: a0 + len, action, x0: x, x1: target, face });
      x = target;
      if (a0 + len < a1 - 0.05) segs.push({ t0: a0 + len, t1: a1, action: 'idle', x0: x, x1: x, face });
    } else {
      segs.push({ t0: a0, t1: a1, action: MOVING[action] ? 'idle' : action, x0: x, x1: x, face });
    }
    t = a1;
  });
  if (exitLen) {
    exitX = off(c.exit);
    const d = Math.abs(exitX - x);
    const run = d / (GAIT.walk.speed * s) > exitLen;
    segs.push({ t0: endMain, t1: dur + 5, action: run ? 'run' : 'walk', x0: x, x1: exitX, face: exitX > x ? 1 : -1, speed: (run ? GAIT.run.speed : GAIT.walk.speed) * s });
  }
  if (!segs.length) segs.push({ t0: 0, t1: dur, action: 'idle', x0: X, x1: X, face: face0 });
  segs[segs.length - 1].t1 = Math.max(segs[segs.length - 1].t1, dur + 5);
  // distância acumulada (para a fase da passada não "patinar")
  return segs;
}

// Posição x no segmento: movimento com leve aceleração/desaceleração.
function segX(seg, t) {
  if (seg.x0 === seg.x1) return seg.x0;
  if (seg.speed) { // saída: anda até sumir, velocidade constante
    const d = (t - seg.t0) * seg.speed;
    return seg.x0 + Math.sign(seg.x1 - seg.x0) * Math.min(Math.abs(seg.x1 - seg.x0) + 400, d);
  }
  const u = clamp01((t - seg.t0) / Math.max(0.01, seg.t1 - seg.t0));
  const f = 0.6 * u + 0.4 * smooth(u);
  return lerp(seg.x0, seg.x1, f);
}

const BLEND = 0.32;
export function stateAt(c, segs, t) {
  let i = segs.findIndex((sg) => t < sg.t1);
  if (i < 0) i = segs.length - 1;
  const seg = segs[i];
  const g = t + c.seed;
  const poseFor = (sg) => {
    const x = segX(sg, Math.min(t, sg.t1 + 10));
    const phase = MOVING[sg.action] ? (Math.abs(x - sg.x0) / cycleLen(sg.action, c.scale)) * TAU + c.seed : 0;
    let p = basePose(sg.action, Math.max(0, t - sg.t0), g, phase, c.seed);
    if (c.speaking && !MOVING[sg.action] && sg.action !== 'fall' && sg.action !== 'cower') p = speakLayer(p, sg.action, g, c.seed);
    return p;
  };
  let pose = poseFor(seg);
  const x = segX(seg, t);
  const k = (t - seg.t0) / BLEND;
  if (i > 0 && k < 1) pose = mix(poseFor(segs[i - 1]), pose, smooth(k));
  return { x, face: seg.face, pose, action: seg.action, s: c.scale };
}

// Ponto (em coords do mundo) da cabeça / pescoço, considerando a pose.
export function headPos(st, groundY) {
  const { pose: p, s, face, x } = st;
  const rot = (v, a) => { const r = a * D2R; return [v[0] * Math.cos(r) - v[1] * Math.sin(r), v[0] * Math.sin(r) + v[1] * Math.cos(r)]; };
  // local (personagem olhando p/ direita, origem nos pés)
  let neck = rot([0, -140 * p.torsoS], p.lean); neck = [neck[0], neck[1] - 150 + p.dy];
  let head = rot([0, -40], p.head + p.lean); head = [neck[0] + head[0], neck[1] + head[1]];
  head = rot(head, p.rot); neck = rot(neck, p.rot);
  const w = (v) => [x + face * s * v[0] + p.jx, groundY - p.lift * s + s * v[1]];
  return { head: w(head), neck: w(neck) };
}

// ---------- partes padrão ----------
export function defaultParts(color) {
  const c = color || '#2a2f3a';
  return {
    head: `<path d="M-9,6 L-9,-16 L9,-16 L9,6Z" fill="${c}"/><circle cx="2" cy="-44" r="33" fill="${c}"/><path d="M32,-48 l10,9 l-10,3z" fill="${c}"/>`,
    torso: `<path d="M-30,12 Q-30,0 -16,0 L16,0 Q30,0 30,12 L24,138 Q0,147 -24,138Z" fill="${c}"/>`,
    armL: `<rect x="-10" y="-6" width="20" height="118" rx="10" fill="${c}"/><circle cx="1" cy="116" r="11" fill="${c}"/>`,
    armR: `<rect x="-10" y="-6" width="20" height="118" rx="10" fill="${c}"/><circle cx="1" cy="116" r="11" fill="${c}"/>`,
    legL: `<path d="M-14,-8 L14,-8 L11,140 L-11,140Z" fill="${c}"/><path d="M-12,134 L24,137 Q32,150 22,150 L-12,150Z" fill="${c}"/>`,
    legR: `<path d="M-14,-8 L14,-8 L11,140 L-11,140Z" fill="${c}"/><path d="M-12,134 L24,137 Q32,150 22,150 L-12,150Z" fill="${c}"/>`,
  };
}

export function normalizeCast(cast, seedBase) {
  return (Array.isArray(cast) ? cast : []).map((c, i) => {
    const def = defaultParts(c.color);
    const parts = {};
    for (const k of ['head', 'torso', 'armL', 'armR', 'legL', 'legR']) parts[k] = sanitizeSvg(c.parts?.[k]) || def[k];
    return {
      ...c,
      parts,
      x: typeof c.x === 'number' ? c.x : 0.3 + 0.4 * i,
      scale: Math.max(0.4, Math.min(1.8, Number(c.scale) || 1)),
      seed: (seedBase * 7.31 + i * 2.17) % 10,
      action: ACTIONS.includes(c.action) ? c.action : 'idle',
    };
  });
}

// ---------- desenho ----------
const Part = ({ svg, tf }) => <g transform={tf} dangerouslySetInnerHTML={{ __html: svg }} />;

const Rig = ({ c, pose: p, back }) => {
  const upper = `translate(0,${(-150 + p.dy).toFixed(2)}) rotate(${p.lean.toFixed(2)}) scale(1,${p.torsoS.toFixed(4)})`;
  const dark = back ? { filter: 'brightness(0.68)' } : undefined;
  return (
    <>
      <g transform={upper} style={dark}><Part svg={c.parts.armL} tf={`translate(-22,-122) rotate(${(-p.armL).toFixed(2)})`} /></g>
      <g transform={`translate(0,${(-150 + p.dy).toFixed(2)})`}>
        <g style={dark}><Part svg={c.parts.legL} tf={`translate(-12,0) rotate(${(-p.legL).toFixed(2)}) scale(1,${p.legLs.toFixed(4)})`} /></g>
        <Part svg={c.parts.legR} tf={`translate(12,0) rotate(${(-p.legR).toFixed(2)}) scale(1,${p.legRs.toFixed(4)})`} />
      </g>
      <g transform={upper}>
        <Part svg={c.parts.torso} tf="translate(0,-140)" />
        <Part svg={c.parts.head} tf={`translate(0,-140) rotate(${p.head.toFixed(2)})`} />
        <Part svg={c.parts.armR} tf={`translate(22,-122) rotate(${(-p.armR).toFixed(2)})`} />
      </g>
    </>
  );
};

// CSS que transforma qualquer desenho em silhueta / contorno / luz de recorte.
export const RIG_CSS = `
.fss :not([fill="none"]){fill:var(--sil)!important}
.fss [stroke]:not([stroke="none"]){stroke:var(--sil)!important}
.fsr :not([fill="none"]){fill:var(--rim)!important}
.fsr [stroke]:not([stroke="none"]){stroke:var(--rim)!important}
.fso *{fill:var(--ol)!important;stroke:var(--ol)!important;stroke-width:9px!important;stroke-linejoin:round}
`;

// Um personagem posicionado no mundo (pés em x,groundY).
export const Figure = ({ c, st, groundY, mode, rimDx, rimDy = -2.5, rimOn = true }) => {
  const { pose: p, s, face, x } = st;
  const tf = `translate(${(x + p.jx).toFixed(2)},${(groundY - p.lift * s).toFixed(2)}) scale(${(face * s).toFixed(4)},${s.toFixed(4)}) rotate(${p.rot.toFixed(2)})`;
  const solid = mode === 'solid';
  return (
    <g transform={tf} style={{ color: c.color || '#2a2f3a' }}>
      {mode === 'outlined' ? <g className="fso"><Rig c={c} pose={p} /></g> : null}
      {rimOn && mode !== 'outlined' ? (
        <g className="fsr" transform={`translate(${(rimDx * face).toFixed(2)},${rimDy.toFixed(2)})`}><Rig c={c} pose={p} /></g>
      ) : null}
      <g className={solid ? 'fss' : undefined}><Rig c={c} pose={p} back={!solid} /></g>
    </g>
  );
};

export const Shadow = ({ st, groundY, strength = 0.5 }) => {
  const { pose: p, s, x } = st;
  const lie = Math.min(1, Math.abs(p.rot) / 80);
  const rx = (72 + 150 * lie) * s * Math.max(0.35, 1 - p.lift / 300);
  const cx = x - st.face * 150 * s * lie;
  return <ellipse cx={cx} cy={groundY + 2} rx={rx} ry={14 * s} fill="url(#fsShadow)" opacity={strength * Math.max(0.3, 1 - p.lift / 260)} />;
};
