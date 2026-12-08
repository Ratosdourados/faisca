// Câmera do modo "story": enquadramentos por tipo de plano, movimentos
// dentro do plano (com curvas suaves) e cortes secos entre planos.
import { Easing } from 'remotion';
import { headPos } from './Character.jsx';

export const SHOT_TYPES = ['establishing', 'wide', 'medium', 'close', 'extreme_close', 'over_shoulder', 'low_angle', 'high_angle'];
export const MOVES = ['static', 'push_in', 'pull_out', 'pan_left', 'pan_right', 'tilt_up', 'tilt_down', 'handheld', 'shake', 'dolly_zoom', 'orbit'];
const ZOOM = { establishing: 1.0, wide: 1.22, medium: 1.95, close: 3.0, extreme_close: 4.6, over_shoulder: 2.2, low_angle: 1.6, high_angle: 1.5 };
const ALT = { establishing: 'wide', wide: 'medium', medium: 'close', close: 'medium', extreme_close: 'close', over_shoulder: 'close', low_angle: 'medium', high_angle: 'medium' };
const ALT_MOVES = ['push_in', 'static', 'handheld', 'pan_right', 'pull_out'];
const io = Easing.bezier(0.42, 0, 0.58, 1);

// Lista final de planos em quadros: [{start, end, type, move, focus}]
export function buildShots(shots, frames, fps, look, cast) {
  let list = (Array.isArray(shots) && shots.length ? shots : [{ at: 0, type: 'wide', move: 'push_in', focus: null }])
    .map((s) => ({
      type: SHOT_TYPES.includes(s.type) ? s.type : 'wide',
      move: MOVES.includes(s.move) ? s.move : 'static',
      focus: Number.isInteger(s.focus) && s.focus >= 0 && s.focus < cast.length ? s.focus : null,
      start: Math.round(Math.max(0, Math.min(1, Number(s.at) || 0)) * frames),
    }))
    .sort((a, b) => a.start - b.start);
  list[0].start = 0;
  const minLen = Math.round(0.7 * fps);
  list = list.filter((s, i) => i === 0 || s.start - list[i - 1].start >= minLen);
  list.forEach((s, i) => { s.end = i < list.length - 1 ? list[i + 1].start : frames; });
  if (list.length > 1 && list[list.length - 1].end - list[list.length - 1].start < minLen) {
    const last = list.pop(); list[list.length - 1].end = last.end;
  }
  // Cobertura automática: planos longos demais viram alternância de planos.
  const avg = Math.max(1.5, Number(look?.avgShotSec) || 4) * fps;
  const speaker = cast.findIndex((c) => c.speaking);
  const out = [];
  list.forEach((s, si) => {
    const len = s.end - s.start;
    const n = len > avg * 1.9 ? Math.round(len / avg) : 1;
    for (let k = 0; k < n; k++) {
      const a = s.start + Math.round((len * k) / n); const b = s.start + Math.round((len * (k + 1)) / n);
      if (k % 2 === 0) out.push({ ...s, start: a, end: b });
      else out.push({ type: ALT[s.type], move: ALT_MOVES[(si + k) % ALT_MOVES.length], focus: speaker >= 0 ? speaker : s.focus ?? (cast.length ? 0 : null), start: a, end: b });
    }
  });
  return out;
}

const noise = (t, seed) => Math.sin(t * 1.3 + seed) * 0.5 + Math.sin(t * 2.7 + seed * 2.1) * 0.3 + Math.sin(t * 5.9 + seed * 3.7) * 0.2;

// Sujeito do plano: personagem em foco ou o grupo visível.
function subject(focus, states, cast, groundY, tLag, visW) {
  let pick = focus != null && states[focus] ? [focus] : states.map((_, i) => i).filter((i) => states[i].x > 40 && states[i].x < 1880);
  if (!pick.length) return null;
  if (pick.length > 1) {
    const xs = pick.map((i) => states[i].x);
    if (Math.max(...xs) - Math.min(...xs) > visW * 0.75) { // não cabem todos: fica com quem fala (ou o mais central)
      const sp = pick.find((i) => cast[i].speaking);
      pick = [sp ?? pick.reduce((a, b) => (Math.abs(states[a].x - 960) < Math.abs(states[b].x - 960) ? a : b))];
    }
  }
  let x = 0; let top = 1e9; let headY = 0; let fy = 0; let s = 0;
  pick.forEach((i) => {
    const cur = states[i]; const lag = tLag[i] || cur;
    const lim = visW * 0.12;
    const st = { ...lag, x: cur.x + Math.max(-lim, Math.min(lim, lag.x - cur.x)) };
    const gy = typeof cast[i].y === 'number' ? cast[i].y * 1080 : groundY;
    const h = headPos(st, gy);
    x += st.x; top = Math.min(top, h.head[1] - 72 * st.s); headY += h.head[1]; fy += gy; s += st.s;
  });
  const n = pick.length;
  return { x: x / n, top, headY: headY / n, fy: fy / n, s: s / n, face: pick.length === 1 ? states[pick[0]].face : 0, idx: pick };
}
// Estado da câmera num quadro. Retorna {cx, cy, Z, roll, tilt, bgZoom, orbit, ots}
export function cameraAt({ shot, f, fps, W, H, base, look, states, lagStates, cast, groundY, seed, shake = 0, safe = 0 }) {
  const e = Math.max(0, Math.min(1, look.cameraEnergy ?? 0.5));
  const A = 0.35 + 1.3 * e;
  const len = Math.max(1, shot.end - shot.start);
  const p = io(Math.max(0, Math.min(1, (f - shot.start) / len)));
  const t = f / fps;
  const aspect = W / H;
  let Z = ZOOM[shot.type];
  const visH0 = (Zz) => H / (base * Zz);
  const vis = visH0(Z); const visW = vis * aspect;
  const subj = subject(shot.focus, states, cast, groundY, lagStates, visW);
  let cx = 960; let cy = 540; let tilt = 0; let ots = null;
  if (shot.type === 'establishing' || !subj) {
    cx = subj && aspect < 1 ? subj.x : 960; cy = 540;
  } else {
    const lead = subj.face * visW * 0.1;
    cx = subj.x + lead;
    switch (shot.type) {
      case 'wide': cy = subj.fy + (0.12 + safe) * vis - vis / 2; cx = subj.x + lead * 0.5; break;
      case 'medium': cy = subj.top - (0.1 + safe) * vis + vis / 2; break;
      case 'close': cy = subj.top - (0.08 + safe) * vis + vis / 2; break;
      case 'extreme_close': cy = subj.headY + 0.04 * vis; cx = subj.x + subj.face * 8 * subj.s; break;
      case 'low_angle': cy = subj.fy + (0.06 + safe) * vis - vis / 2; tilt = 7; break;
      case 'high_angle': cy = subj.top + (0.2 - safe) * vis; tilt = -7; break;
      case 'over_shoulder': {
        cy = subj.top - (0.12 + safe) * vis + vis / 2;
        const fi = subj.idx[0];
        let other = -1; let best = 1e9;
        states.forEach((st, i) => { if (i !== fi && st.x > -100 && st.x < 2020) { const d = Math.abs(st.x - states[fi].x); if (d < best) { best = d; other = i; } } });
        const side = other >= 0 ? Math.sign(states[other].x - states[fi].x) || 1 : -subj.face || -1;
        cx = subj.x + side * visW * 0.17;
        ots = { other, side };
        break;
      }
      default: break;
    }
  }
  // movimento dentro do plano
  let bgZoom = 1; let orbit = 0; let roll = 0; let ox = 0; let oy = 0;
  switch (shot.move) {
    case 'push_in': Z *= 1 + 0.17 * A * p; break;
    case 'pull_out': Z *= 1 + 0.17 * A * (1 - p); break;
    case 'pan_left': cx += visW * 0.2 * A * (0.5 - p); break;
    case 'pan_right': cx -= visW * 0.2 * A * (0.5 - p); break;
    case 'tilt_up': cy += vis * 0.2 * A * (0.5 - p); break;
    case 'tilt_down': cy -= vis * 0.2 * A * (0.5 - p); break;
    case 'dolly_zoom': Z *= 1 + 0.06 * p; bgZoom = 1 + 0.5 * A * p; break;
    case 'orbit': orbit = (p - 0.5) * 2 * 240 * A; Z *= 1.04; roll = (p - 0.5) * 1.2 * A; break;
    case 'handheld': break;
    case 'shake': break;
    default: Z *= 1 + 0.02 * A * p; break; // static: respiração mínima
  }
  let amp = 0; let rollAmp = 0; let fq = 1;
  if (shot.move === 'handheld') { amp = 0.007 * A; rollAmp = 0.35 * A; fq = 1; }
  if (shot.move === 'shake') { amp = 0.022 * A; rollAmp = 1.1 * A; fq = 4.5; }
  if (shake > 0) { amp += 0.02 * shake; rollAmp += 0.8 * shake; fq = Math.max(fq, 5); }
  // leve "câmera na mão" sempre presente (vida), menor que o handheld
  amp += 0.0018 * A; rollAmp += 0.08 * A;
  const v = visH0(Z);
  ox = noise(t * fq, seed) * amp * v; oy = noise(t * fq * 1.1, seed + 9) * amp * v * 0.8;
  roll += noise(t * fq * 0.8, seed + 4) * rollAmp;
  // sobra para não mostrar bordas (tremida, rolagem, perspectiva)
  const over = 1 + 2.4 * amp + Math.abs(roll) * 0.03 + (tilt ? 0.12 : 0) + (look.rock ? look.rock * 0.05 : 0);
  Z *= over;
  const vh = visH0(Z); const vw = vh * aspect;
  cx = Math.max(vw / 2, Math.min(1920 - vw / 2, cx + ox));
  cy = Math.max(vh / 2, Math.min(1080 - vh / 2, cy + oy));
  return { cx, cy, Z, roll, tilt, bgZoom, orbit, ots };
}
