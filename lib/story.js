// Histórias animadas: junta formato + personagens + cenários num "story"
// para o roteirista (ai.js) e depois expande o roteiro para o motor de
// animação (animacao/Story.jsx): desenhos dos cenários e dos personagens.
import * as store from './store.js';
import { getStyle } from './styles.js';

export const isStory = (style) => !!style?.story;

// Elenco e cenários de um vídeo: os escolhidos no vídeo ou os principais do formato.
export function storyContext(p, molde, style) {
  // um por nome: o roteiro e o motor identificam personagens/cenários pelo nome
  const pick = (coll, ids) => {
    const seen = new Set();
    return (ids || []).map((id) => store.get(coll, id)).filter((x) => {
      if (!x) return false;
      const k = String(x.name || '').trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const cast = pick('characters', p.castIds?.length ? p.castIds : molde.castIds);
  const settings = pick('cenarios', p.cenarioIds?.length ? p.cenarioIds : molde.cenarioIds);
  return {
    cast: cast.map((c) => ({ id: c.id, name: c.name, about: [c.about, c.appearance].filter(Boolean).join(' — ') })),
    settings: settings.map((s) => ({ id: s.id, name: s.name, about: s.about })),
    camera: style.camera,
    avgShotSec: style.look?.avgShotSec,
    scriptGuide: molde.scriptGuide || '',
    animationGuide: molde.animationGuide || style.notes || '',
    characterMap: p.characterMap || [],
    keepLanguage: p.translate === false && p.reference?.analysis?.language ? p.reference.analysis.language : null,
  };
}

// Voz de cada cena: a do personagem que fala, senão a do formato.
export function voiceFor(scene, molde, ctx) {
  if (scene.speaker && scene.speaker !== 'narrador' && ctx) {
    const c = ctx.cast.find((x) => x.name === scene.speaker);
    const ch = c && store.get('characters', c.id);
    if (ch?.voice) return { voice: ch.voice, rate: Number(ch.voiceRate) || 0 };
  }
  return { voice: molde.voice, rate: Number(molde.voiceRate) || 0 };
}

const fallbackSetting = { layers: [], sky: ['#0b1220', '#2a3b5c'], light: '#f4a261', ambient: 'none' };

// Roteiro → props do motor (cada cena ganha os desenhos de verdade).
export function expandScene(scene, ctx) {
  const st = scene.story;
  if (!st) return null;
  const set = ctx.settings.find((s) => s.name === st.setting) || ctx.settings[0];
  const drawn = set && store.get('cenarios', set.id)?.drawing;
  const cast = (st.cast || []).map((c) => {
    const ref = ctx.cast.find((x) => x.name === c.who);
    const ch = ref && store.get('characters', ref.id);
    if (!ch) return null;
    return { name: ch.name, color: ch.drawing?.color || ch.color || '#888888', parts: ch.drawing?.parts || {}, x: Math.min(0.9, Math.max(0.1, Number(c.x) || 0.5)), facing: c.facing === 'left' ? 'left' : 'right', action: c.action || 'idle', speaking: !!c.speaking || scene.speaker === ch.name, scale: 1, enter: c.enter || 'none', exit: c.exit || 'none' };
  }).filter(Boolean);
  const shots = (st.shots || []).filter((s) => s && s.type).map((s) => ({ at: Math.min(0.95, Math.max(0, Number(s.at) || 0)), type: s.type, move: s.move || 'static', focus: Number.isInteger(s.focus) && s.focus >= 0 && s.focus < cast.length ? s.focus : null })).sort((a, b) => a.at - b.at);
  if (!shots.length || shots[0].at > 0) shots.unshift({ at: 0, type: 'wide', move: 'static', focus: null });
  return {
    setting: { ...(drawn || fallbackSetting), ground: drawn?.groundY ? Math.min(0.95, Math.max(0.6, drawn.groundY / 1080)) : 0.86, ambient: st.ambient && st.ambient !== 'none' ? st.ambient : drawn?.ambient || 'none' },
    cast,
    shots,
    transitionIn: st.transitionIn || 'cut',
  };
}

// Elenco/cenários para a prévia de aprovação de um formato.
export function previewScenes(molde) {
  const style = getStyle(molde.styleId);
  const ctx = storyContext({}, molde, style);
  if (!ctx.settings.length || !ctx.cast.length) return null; // usa a amostra do motor
  const moves = style.camera?.moves || ['push_in'];
  const types = style.camera?.shotTypes || ['wide', 'medium', 'close'];
  const mk = (si, castIdx, line, k) => ({
    speaker: 'narrador', narration: line, onScreen: '',
    story: {
      setting: ctx.settings[si % ctx.settings.length].name,
      cast: castIdx.map((ci, j) => ({ who: ctx.cast[ci % ctx.cast.length].name, x: castIdx.length === 1 ? 0.5 : 0.3 + j * 0.4, facing: j ? 'left' : 'right', action: j ? 'talk' : k ? 'walk' : 'idle', speaking: !!j, enter: 'none', exit: 'none' })),
      shots: [0, 0.34, 0.68].map((at, i) => ({ at, type: types[(i + k) % types.length], move: moves[(i + k) % moves.length], focus: castIdx.length ? i % castIdx.length : -1 })),
      transitionIn: (style.camera?.transitions || ['cut'])[k % (style.camera?.transitions?.length || 1)],
      ambient: 'none',
    },
  });
  const two = ctx.cast.length > 1 ? [0, 1] : [0];
  return [mk(0, two, 'Prévia do formato: cenário, personagens e câmera.', 0), mk(1, [0], 'Segundo plano: troca de cenário e de enquadramento.', 1)].map((s) => ({ frames: 150, narration: s.narration, story: expandScene(s, ctx) }));
}
