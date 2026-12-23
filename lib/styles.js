// Estilos de edição. Cada estilo é só um conjunto de parâmetros que o
// renderizador (render.js) interpreta — por isso é fácil criar novos ou
// deixar a IA "aprender" um a partir de um vídeo de referência.
import * as store from './store.js';
import { ANIM_STYLE_LIST } from './estilos.js';
import { YOUTUBE_STYLES } from './estilos-youtube.js';

import { FONTS } from './plataforma.js';
export { FONTS };

// Esquema de um estilo (também usado como JSON Schema para a IA).
export const STYLE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'name', 'bgType', 'bgColors', 'font', 'textColor', 'accentColor', 'boxColor',
    'captionPos', 'captionSize', 'uppercase', 'motion', 'filter', 'grain',
    'vignette', 'wordsPerCaption', 'headline',
  ],
  properties: {
    name: { type: 'string', description: 'Nome curto do estilo' },
    bgType: { type: 'string', enum: ['gradient', 'solid', 'stock'], description: 'stock = fotos de banco de imagens (se houver chave Pexels), senão gradiente' },
    bgColors: { type: 'array', items: { type: 'string', description: 'cor #RRGGBB' }, description: '2 cores #RRGGBB' },
    font: { type: 'string', enum: Object.keys(FONTS) },
    textColor: { type: 'string', description: '#RRGGBB' },
    accentColor: { type: 'string', description: '#RRGGBB usado em títulos/destaques' },
    boxColor: { type: 'string', description: '#RRGGBB da caixa atrás da legenda, ou "none"' },
    captionPos: { type: 'string', enum: ['bottom', 'center', 'top'] },
    captionSize: { type: 'integer', description: 'tamanho da fonte da legenda em px para 1080p (40-110)' },
    uppercase: { type: 'boolean' },
    motion: { type: 'string', enum: ['zoom', 'pan', 'stop', 'none'], description: 'stop = quadro a quadro (stop-motion)' },
    filter: { type: 'string', enum: ['none', 'sepia', 'mono', 'pixel', 'warm', 'cool', 'contrast'] },
    grain: { type: 'boolean' },
    vignette: { type: 'boolean' },
    wordsPerCaption: { type: 'integer', description: '1 a 8 palavras por legenda' },
    headline: { type: 'boolean', description: 'mostrar um título curto de cada cena' },
  },
};

// Os 18 estilos de edição antigos voltaram em lib/estilos-youtube.js (vídeos
// narrados longos). Formatos de história aprendem o estilo com referências
// (ver lib/refs.js). Este
// estilo "base" é só o ponto de partida do motor de histórias (animacao/Story.jsx).
export const LOOK_DEFAULT = { silhouette: 'solid', outline: '#000000', grade: 'teal_orange', grain: true, letterbox: false, vignette: true, depthBlur: true, cameraEnergy: 0.6, avgShotSec: 3.5 };
export const BUILTIN_STYLES = [
  { id: 'base', engine: 'animado', story: true, hidden: true, name: 'Padrão (história animada)', bgType: 'gradient', bgColors: ['#0b1220', '#1b2a44'], font: 'segoeuib', textColor: '#ffffff', accentColor: '#f4a261', accent2: '#5b8def', boxColor: 'none', captionPos: 'bottom', captionSize: 52, uppercase: false, motion: 'none', filter: 'none', grain: true, vignette: true, wordsPerCaption: 5, headline: false, look: LOOK_DEFAULT, camera: { moves: ['push_in', 'pan_right', 'static', 'handheld'], transitions: ['cut', 'cut', 'fade'], shotTypes: ['wide', 'medium', 'close'] } },
];
export function allStyles() {
  return [...store.list('customStyles'), ...YOUTUBE_STYLES, ...ANIM_STYLE_LIST];
}

// Fundo do vídeo narrado: 'photo' (só fotos), 'mix' (vídeos e fotos) ou 'video' (só vídeos).
export function mediaOf(style, molde) {
  if (!style || style.bgType !== 'stock' || style.engine) return null;
  return ['photo', 'mix', 'video'].includes(molde?.media) ? molde.media : style.media || 'photo';
}

export function getStyle(id) {
  return allStyles().find((s) => s.id === id) || BUILTIN_STYLES[0];
}

const HEX = /^#[0-9a-fA-F]{6}$/;
export function sanitizeStyle(s) {
  const out = {};
  const d = BUILTIN_STYLES[0];
  out.name = String(s.name || 'Meu estilo').slice(0, 40);
  if (s.engine === 'animado') out.engine = 'animado';
  if (HEX.test(s.accent2)) out.accent2 = s.accent2;
  out.bgType = ['gradient', 'solid', 'stock'].includes(s.bgType) ? s.bgType : d.bgType;
  const cols = Array.isArray(s.bgColors) ? s.bgColors.filter((c) => HEX.test(c)) : [];
  out.bgColors = [cols[0] || '#111111', cols[1] || cols[0] || '#333333'];
  out.font = FONTS[s.font] ? s.font : d.font;
  out.textColor = HEX.test(s.textColor) ? s.textColor : '#ffffff';
  out.accentColor = HEX.test(s.accentColor) ? s.accentColor : '#ffd60a';
  out.boxColor = HEX.test(s.boxColor) ? s.boxColor : 'none';
  out.captionPos = ['bottom', 'center', 'top'].includes(s.captionPos) ? s.captionPos : 'bottom';
  out.captionSize = Math.min(120, Math.max(32, parseInt(s.captionSize, 10) || 64));
  out.uppercase = !!s.uppercase;
  out.motion = ['zoom', 'pan', 'stop', 'none'].includes(s.motion) ? s.motion : 'none';
  out.filter = ['none', 'sepia', 'mono', 'pixel', 'warm', 'cool', 'contrast'].includes(s.filter) ? s.filter : 'none';
  out.grain = !!s.grain;
  out.vignette = !!s.vignette;
  out.wordsPerCaption = Math.min(8, Math.max(1, parseInt(s.wordsPerCaption, 10) || 4));
  out.headline = !!s.headline;
  if (['mix', 'video'].includes(s.media)) out.media = s.media;
  if (s.story) out.story = true;
  out.look = sanitizeLook(s.look);
  out.camera = sanitizeCamera(s.camera);
  if (s.notes) out.notes = String(s.notes).slice(0, 3000);
  return out;
}

const pick = (v, list, d) => (list.includes(v) ? v : d);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function sanitizeLook(l = {}) {
  const d = LOOK_DEFAULT;
  return {
    silhouette: pick(l.silhouette, ['solid', 'flat', 'outlined'], d.silhouette),
    outline: HEX.test(l.outline) ? l.outline : d.outline,
    grade: pick(l.grade, ['none', 'warm', 'cool', 'teal_orange', 'noir', 'sepia', 'vivid'], d.grade),
    grain: l.grain === undefined ? d.grain : !!l.grain,
    letterbox: !!l.letterbox,
    vignette: l.vignette === undefined ? d.vignette : !!l.vignette,
    depthBlur: l.depthBlur === undefined ? d.depthBlur : !!l.depthBlur,
    cameraEnergy: num(l.cameraEnergy, 0, 1, d.cameraEnergy),
    avgShotSec: num(l.avgShotSec, 0.8, 15, d.avgShotSec),
  };
}
export const SHOT_TYPES = ['establishing', 'wide', 'medium', 'close', 'extreme_close', 'over_shoulder', 'low_angle', 'high_angle'];
export const MOVES = ['static', 'push_in', 'pull_out', 'pan_left', 'pan_right', 'tilt_up', 'tilt_down', 'handheld', 'shake', 'dolly_zoom', 'orbit'];
export const TRANSITIONS = ['cut', 'fade', 'dip_black', 'whip_left', 'whip_right', 'zoom_through', 'iris'];
export function sanitizeCamera(c = {}) {
  const arr = (v, list, d) => { const x = (Array.isArray(v) ? v : []).filter((i) => list.includes(i)); return x.length ? x.slice(0, 12) : d; };
  const d = BUILTIN_STYLES[0].camera;
  return { moves: arr(c.moves, MOVES, d.moves), transitions: arr(c.transitions, TRANSITIONS, d.transitions), shotTypes: arr(c.shotTypes, SHOT_TYPES, d.shotTypes) };
}