import { AbsoluteFill, Img } from 'remotion';
import { ThemeCtx, hexA } from './anim.js';
import { Background } from './Background.jsx';

// Thumbnail 1280×720: texto enorme à esquerda (última palavra em destaque) e,
// à direita, a foto (se houver) ou um ícone gigante com brilho.
export const Thumb = ({ text, icon, image, theme: t }) => {
  const words = String(text || '').toUpperCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const last = words.length > 1 ? words.pop() : null;
  const len = [...words, last || ''].join(' ').length;
  const size = len > 26 ? 92 : len > 18 ? 108 : 128;
  return (
    <ThemeCtx.Provider value={t}>
      <AbsoluteFill style={{ background: t.bg1, fontFamily: t.headFont, overflow: 'hidden' }}>
        <Background still />
        {image ? (
          <AbsoluteFill style={{ left: '38%' }}>
            <Img src={image} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'saturate(1.25) contrast(1.1)' }} />
            <AbsoluteFill style={{ background: `linear-gradient(90deg, ${t.bg1} 0%, ${hexA(t.bg1, 0.6)} 30%, transparent 70%)` }} />
          </AbsoluteFill>
        ) : (
          <div style={{ position: 'absolute', right: 40, top: '50%', translate: '0 -50%', width: 470, height: 470, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 270, background: `radial-gradient(circle at 35% 30%, ${hexA(t.accent, 0.5)}, ${hexA(t.accent2, 0.25)} 70%)`, border: `6px solid ${hexA(t.accent, 0.7)}`, boxShadow: `0 0 160px ${hexA(t.accent, 0.55)}` }}>
            <span style={{ lineHeight: 1, rotate: '-8deg' }}>{icon || '✨'}</span>
          </div>
        )}
        <div style={{ position: 'absolute', left: 56, top: 0, bottom: 0, width: '62%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
          <div style={{ fontSize: size, fontWeight: 900, lineHeight: 0.98, letterSpacing: '-0.03em', color: t.ink, textShadow: `0 6px 0 ${hexA('#000000', 0.35)}, 0 0 40px ${hexA('#000000', 0.4)}` }}>{words.join(' ')}</div>
          {last ? (
            <div style={{ alignSelf: 'flex-start', marginTop: 14, padding: '4px 22px 10px', background: t.accent, color: t.light ? '#ffffff' : t.bg1, fontSize: size, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.03em', borderRadius: 18, rotate: '-2deg', boxShadow: `0 12px 40px ${hexA(t.accent, 0.45)}` }}>{last}</div>
          ) : null}
        </div>
      </AbsoluteFill>
    </ThemeCtx.Provider>
  );
};
