// Utilidades de animação compartilhadas pelas cenas.
import { createContext, useContext } from 'react';
import { Easing, interpolate, spring, useVideoConfig } from 'remotion';

export const ThemeCtx = createContext(null);
export const useTheme = () => useContext(ThemeCtx);

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
export const EASE = Easing.bezier(0.16, 1, 0.3, 1);

// Unidade: 1u = 1px numa tela de 1080 de altura (ou largura, no vertical).
export const useU = () => {
  const { width, height } = useVideoConfig();
  return Math.min(width, height) / 1080;
};
export const useVertical = () => {
  const { width, height } = useVideoConfig();
  return height > width;
};

// Mola suave (sem quicar) e mola com leve "pop".
export const soft = (frame, fps, delay = 0) => spring({ frame: frame - delay, fps, config: { damping: 200 } });
export const pop = (frame, fps, delay = 0) => spring({ frame: frame - delay, fps, config: { damping: 13, mass: 0.7 } });
export const ease = (frame, a, b, from = 0, to = 1) => interpolate(frame, [a, Math.max(a + 1, b)], [from, to], { ...clamp, easing: EASE });

export function hexA(hex, a) {
  const h = String(hex || '#000000').replace('#', '');
  const n = parseInt(h.length === 3 ? [...h].map((x) => x + x).join('') : h.slice(0, 6), 16) || 0;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// Tamanho de fonte que cabe: textos longos encolhem.
export const fitSize = (text, base, min, chars = 18) => {
  const len = String(text || '').length;
  return Math.max(min, Math.min(base, (base * chars) / Math.max(chars, len * 0.62)));
};

export const caseOf = (theme, s) => (theme?.uppercase ? String(s || '').toUpperCase() : String(s || ''));
