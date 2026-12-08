import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { hexA, useTheme, useU } from './anim.js';

// Fundo vivo: manchas de luz que flutuam devagar + grade de pontos à deriva.
// Feito só com gradientes (sem filtros de desfoque), então renderiza rápido.
export const Background = ({ still = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const s = still ? 3 : frame / fps;
  const blob = (cx, cy, r, color, ph) => {
    const x = cx + Math.sin(s * 0.19 + ph) * 0.13;
    const y = cy + Math.cos(s * 0.15 + ph * 1.3) * 0.11;
    return `radial-gradient(circle at ${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%, ${color} 0%, transparent ${r}%)`;
  };
  const glow = t.light ? 0.22 : 0.3;
  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          background: [
            blob(0.18, 0.22, 46, hexA(t.accent, glow), 0),
            blob(0.84, 0.74, 52, hexA(t.accent2, glow + 0.04), 2.1),
            blob(0.6, 0.08, 38, hexA(t.accent2, glow * 0.5), 4.2),
            `linear-gradient(160deg, ${t.bg1} 0%, ${t.bg2} 100%)`,
          ].join(', '),
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(${hexA(t.ink, t.light ? 0.1 : 0.07)} ${1.6 * u}px, transparent ${1.8 * u}px)`,
          backgroundSize: `${46 * u}px ${46 * u}px`,
          backgroundPosition: `${(s * 9 * u).toFixed(1)}px ${(s * 5 * u).toFixed(1)}px`,
          maskImage: 'radial-gradient(ellipse at center, black 25%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 25%, transparent 78%)',
        }}
      />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 50%, ${t.light ? 'rgba(60,40,10,.12)' : 'rgba(0,0,0,.5)'} 100%)` }} />
    </AbsoluteFill>
  );
};
