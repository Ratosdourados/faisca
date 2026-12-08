import { useCurrentFrame, useVideoConfig } from 'remotion';
import { caseOf, hexA, soft, useTheme, useU, useVertical } from './anim.js';

// Legenda com a palavra falada em destaque. chunks = [{start, end, words: [{t, s, e}]}] (em quadros da cena).
export const Captions = ({ chunks }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const vertical = useVertical();
  const c = chunks.find((x) => frame >= x.start && frame < x.end);
  if (!c) return null;
  const p = soft(frame, fps, c.start);
  // No vertical, fica longe da faixa de baixo (legenda/botões do TikTok e Reels)
  // e da coluna de botões da direita.
  const pos = t.captionPos === 'top' ? { top: vertical ? '14%' : '7%' } : t.captionPos === 'center' ? { top: '50%' } : { bottom: vertical ? '27%' : '6.5%' };
  return (
    <div style={{ position: 'absolute', left: 0, right: vertical ? '12%' : 0, display: 'flex', justifyContent: 'center', padding: `0 ${60 * u}px`, ...pos }}>
      <div
        style={{
          maxWidth: vertical ? '96%' : '78%',
          padding: `${14 * u}px ${30 * u}px`,
          borderRadius: 22 * u,
          background: hexA(t.light ? '#ffffff' : '#000000', t.light ? 0.72 : 0.42),
          boxShadow: `0 ${10 * u}px ${40 * u}px ${hexA('#000000', t.light ? 0.08 : 0.25)}`,
          fontSize: (vertical ? 58 : 46) * u,
          fontWeight: 700,
          lineHeight: 1.25,
          textAlign: 'center',
          opacity: p,
          scale: String(0.94 + 0.06 * p),
          translate: `0 ${(1 - p) * 14 * u}px`,
        }}
      >
        {c.words.map((w, i) => {
          const active = frame >= w.s && frame < w.e;
          const said = frame >= w.s;
          return (
            <span key={i} style={{ color: active ? t.accent : t.ink, opacity: said ? 1 : 0.55 }}>
              {caseOf(t, w.t)}{i < c.words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
};
