// Quanto falta para cada vídeo ficar pronto.
// Cada etapa produzida tem o tempo medido (store: timings). A estimativa usa a mediana
// dos últimos vídeos do mesmo estilo; sem histórico, os valores de partida abaixo.
// Durante uma etapa com porcentagem, vale o ritmo real dela.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import { getStyle, mediaOf } from './styles.js';
import { isEstilo } from './estilos.js';

const PHASES = {
  estilo: ['roteiro', 'narração', 'escrita', 'conferência', 'gravação', 'junção', 'opções'],
  animado: ['roteiro', 'imagens', 'narração', 'edição', 'thumbnail', 'opções'],
  fotos: ['roteiro', 'imagens', 'narração', 'edição', 'thumbnail', 'opções'],
  videos: ['roteiro', 'imagens', 'narração', 'edição', 'thumbnail', 'opções'],
};
// Partida, em segundos: [fixo, por segundo de vídeo]. Medidos nos vídeos de dezembro/2026;
// "escrita" e "gravação" foram calculados e valem só até o primeiro vídeo terminar.
const START = {
  roteiro: { all: [45, 0] },
  imagens: { all: [10, 0], videos: [5, 0.5] },
  narração: { all: [4, 0.35], clone: [120, 20] },
  escrita: { all: [720, 0] },
  conferência: { all: [25, 0] },
  gravação: { all: [10, 10] },
  junção: { all: [5, 0.7] },
  edição: { animado: [20, 8], fotos: [5, 1.05], videos: [5, 2] },
  thumbnail: { all: [5, 0] },
  opções: { all: [280, 0] },
};
const REUSED = ['roteiro', 'imagens', 'narração']; // ao refazer, podem vir prontas: não ensinam o tempo
const ACTIVE = ['roteiro', 'imagens', 'narração', 'edição', 'thumbnail'];
const LABEL = {
  roteiro: 'Escrever o roteiro', imagens: 'Buscar as fotos', narração: 'Gerar as vozes', escrita: 'IA desenhar a animação', conferência: 'Conferir a animação',
  gravação: 'Gravar os quadros', junção: 'Juntar imagem e som', edição: 'Montar o vídeo', thumbnail: 'Criar a capa', opções: '3 títulos e 3 thumbs',
};
const PER_SEC = ['narração', 'gravação', 'junção', 'edição'];

const styleOf = (p) => getStyle(p.styleId || store.get('moldes', p.moldeId)?.styleId);
const moldeOf = (p) => store.get('moldes', p.moldeId);
const kindOf = (s, p) => (isEstilo(s) ? 'estilo' : s?.engine === 'animado' ? 'animado' : ['mix', 'video'].includes(mediaOf(s, moldeOf(p))) ? 'videos' : 'fotos');
const clonedVoice = (p) => String(moldeOf(p)?.voice || '').startsWith('clone:');
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function videoSec(p) {
  const scenes = p.pkg?.scenes || [];
  if (scenes.length && scenes.every((s) => s.duration)) return scenes.reduce((a, s) => a + s.duration, 0) + 4;
  const text = scenes.length ? scenes.map((s) => s.narration).join(' ') : p.manualScript;
  if (text) return text.split(/\s+/).length / 2.4 + 4;
  return Math.max(0.25, Number(store.get('moldes', p.moldeId)?.durationMin) || 1) * 60;
}

function expected(phase, kind, styleId, sec, clone) {
  const all = (store.getDb().timings || []).filter((t) => t.kind === kind && t.phases[phase] > 0 && (phase !== 'narração' || !!t.clone === clone));
  const same = all.filter((t) => t.styleId === styleId);
  const use = (same.length ? same : all).slice(-8);
  if (use.length) {
    const perSec = PER_SEC.includes(phase);
    return median(use.map((t) => (perSec ? t.phases[phase] / t.videoSec : t.phases[phase]))) * (perSec ? sec : 1);
  }
  const [fixed, rate] = (phase === 'narração' && clone && START.narração.clone) || START[phase][kind] || START[phase].all;
  return fixed + rate * sec;
}

function phasesOf(p, kind) {
  let list = PHASES[kind];
  if (p.pkg && !p.reviseFeedback) list = list.filter((x) => x !== 'roteiro');
  if (p.makeThumb === false) list = list.filter((x) => x !== 'thumbnail');
  if (kind === 'estilo') {
    const dir = path.join(store.PROJECTS_DIR, p.id);
    if (!p.reviseFeedback && fs.existsSync(path.join(dir, 'anim.html'))) list = list.filter((x) => x !== 'escrita');
    if (!p.reviseFeedback && fs.existsSync(path.join(dir, 'voice_0.wav')) && p.pkg) list = list.filter((x) => x !== 'narração');
  }
  return list;
}

// Porcentagem da etapa atual já feita (0 a 1), quando a etapa mede isso.
function fraction(p) {
  const x = p.stageProgress || 0;
  if (p.phase === 'gravação') return (x - 15) / 80;
  if (['edição', 'narração', 'imagens'].includes(p.phase)) return x / 100;
  return 0;
}

// Tempo só deste vídeo: { sec, late, learned, steps: [{ name, sec, state, spent }] }
// state: feito | agora | falta. Em "agora", sec é o que falta nesta etapa.
function own(p, now) {
  const style = styleOf(p), kind = kindOf(style, p), sec = videoSec(p), clone = clonedVoice(p);
  const name = (x) => (x === 'imagens' && kind === 'videos' ? 'Buscar os vídeos e fotos' : LABEL[x]);
  const learned = (store.getDb().timings || []).some((t) => t.kind === kind && t.styleId === style.id);
  const exp = (x) => expected(x, kind, style.id, sec, clone);
  if (!ACTIVE.includes(p.status)) {
    const steps = phasesOf(p, kind).map((x) => ({ name: name(x), sec: Math.round(exp(x)), state: 'falta' }));
    return { sec: steps.reduce((a, s) => a + s.sec, 0), late: false, learned, steps };
  }
  const list = PHASES[kind].filter((x) => x !== 'thumbnail' || p.makeThumb !== false);
  const phase = p.phase || p.status;
  const spent = Math.max(0, (now - (p.phaseAt || now)) / 1000);
  const f = fraction(p), x = exp(phase in START ? phase : 'edição');
  let left = x - spent, late = false;
  if (f >= 0.05 && spent > 5) left = (spent * (1 - f)) / f;
  else if (left < x * 0.15) { left = Math.max(x, spent) * 0.15; late = spent > x; }
  const at = list.indexOf(phase);
  const steps = list.map((n, i) => (i < at ? { name: name(n), state: 'feito', spent: Math.round(p.times?.[n] || 0) }
    : i === at ? { name: name(n), state: 'agora', sec: Math.round(left), spent: Math.round(spent) }
      : { name: name(n), state: 'falta', sec: Math.round(exp(n)) }));
  return { sec: steps.reduce((a, s) => a + (s.sec || 0), 0), late, learned, steps, spent: Math.round(Object.values(p.times || {}).reduce((a, b) => a + b, 0) + spent) };
}

// Estimativas de todos os vídeos em produção, por id. Um vídeo é feito por vez.
export function all(now = Date.now()) {
  const out = {};
  const ps = store.list('projects');
  const add = (p, before) => {
    const o = own(p, now);
    out[p.id] = { sec: Math.round(o.sec), wait: Math.round(before), late: o.late, learned: o.learned, steps: o.steps, spent: o.spent || 0 };
    return o.sec;
  };
  let line = 0;
  for (const p of ps) if (ACTIVE.includes(p.status) && p.moldeId) line += add(p, 0);
  for (const p of ps.filter((x) => x.status === 'na fila' && x.moldeId).sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0))) line += add(p, line);
  for (const p of ps) if (['rascunho', 'erro'].includes(p.status) && p.moldeId) add(p, 0);
  return out;
}

// Marca a troca de etapa e soma o tempo da anterior.
export function track(p, phase, now = Date.now()) {
  if (p.phase === phase) return;
  if (p.phase && p.phaseAt) p.times = { ...p.times, [p.phase]: (p.times?.[p.phase] || 0) + (now - p.phaseAt) / 1000 };
  p.phase = phase;
  p.phaseAt = phase ? now : null;
}
export function begin(p) {
  Object.assign(p, { phase: null, phaseAt: null, times: {}, timesReused: !!p.pkg });
}
// Vídeo pronto: guarda os tempos para as próximas estimativas.
export function finish(p, total) {
  track(p, null);
  const style = styleOf(p);
  const phases = Object.fromEntries(Object.entries(p.times || {}).filter(([k, v]) => v > 0 && !(p.timesReused && REUSED.includes(k))).map(([k, v]) => [k, Math.round(v * 10) / 10]));
  const db = store.getDb();
  db.timings = [...(db.timings || []), { kind: kindOf(style, p), styleId: style.id, clone: clonedVoice(p), videoSec: Math.max(1, Math.round(total)), phases, at: new Date().toISOString() }].slice(-200);
}
