import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { caseOf, clamp, ease, EASE, fitSize, hexA, pop, soft, useTheme, useU, useVertical } from './anim.js';

// ---------- peças comuns ----------

// Área útil da cena (deixa a faixa de baixo livre para a legenda).
const Stage = ({ children, justify = 'center', align = 'center', gap = 0 }) => {
  const vertical = useVertical();
  const u = useU();
  return (
    <div style={{ position: 'absolute', left: vertical ? '7%' : '8%', right: vertical ? '7%' : '8%', top: vertical ? '12%' : '9%', bottom: vertical ? '28%' : '21%', display: 'flex', flexDirection: 'column', justifyContent: justify, alignItems: align, gap: gap * u }}>
      {children}
    </div>
  );
};

// Palavras que sobem uma a uma.
const Words = ({ text, delay = 0, size, color, weight = 800, stagger = 3, align = 'center', font, italic = false, lh = 1.08 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const words = caseOf(t, text).split(/\s+/).filter(Boolean);
  return (
    <div style={{ fontSize: size, fontWeight: weight, lineHeight: lh, letterSpacing: '-0.02em', color: color || t.ink, fontFamily: font || t.headFont, fontStyle: italic ? 'italic' : 'normal', textAlign: align, display: 'flex', flexWrap: 'wrap', justifyContent: align === 'center' ? 'center' : 'flex-start', columnGap: size * 0.26 }}>
      {words.map((w, i) => {
        const p = soft(frame, fps, delay + i * stagger);
        return <span key={i} style={{ display: 'inline-block', opacity: p, translate: `0 ${((1 - p) * size * 0.55).toFixed(1)}px` }}>{w}</span>;
      })}
    </div>
  );
};

const Kicker = ({ text, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  if (!text) return null;
  const p = soft(frame, fps, delay);
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 * u, padding: `${10 * u}px ${22 * u}px`, borderRadius: 999, background: hexA(t.accent, 0.14), border: `${2 * u}px solid ${hexA(t.accent, 0.45)}`, color: t.accent, fontSize: 26 * u, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', opacity: p, translate: `0 ${(1 - p) * 20 * u}px` }}>
      <span style={{ width: 10 * u, height: 10 * u, borderRadius: 99, background: t.accent }} />
      {text}
    </div>
  );
};

// Círculo com ícone (emoji) e brilho.
const IconBadge = ({ icon, size, delay = 0, glow = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const p = pop(frame, fps, delay);
  return (
    <div style={{ width: size, height: size, flex: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: size * 0.5, background: `radial-gradient(circle at 35% 30%, ${hexA(t.accent, 0.35)}, ${hexA(t.accent2, 0.18)} 70%)`, border: `${Math.max(2, size * 0.02)}px solid ${hexA(t.accent, 0.5)}`, boxShadow: glow ? `0 0 ${size * 0.45}px ${hexA(t.accent, 0.35)}` : 'none', scale: String(Math.max(0, p)), opacity: Math.min(1, p * 1.5) }}>
      <span style={{ lineHeight: 1 }}>{icon || '✨'}</span>
    </div>
  );
};

const AccentBar = ({ delay = 10, width = 260 }) => {
  const frame = useCurrentFrame();
  const t = useTheme();
  const u = useU();
  return <div style={{ height: 8 * u, width: ease(frame, delay, delay + 25) * width * u, borderRadius: 8 * u, background: `linear-gradient(90deg, ${t.accent}, ${t.accent2})` }} />;
};

const card = (t, u) => ({ background: hexA(t.ink, t.light ? 0.05 : 0.06), border: `${2 * u}px solid ${hexA(t.ink, t.light ? 0.1 : 0.1)}`, borderRadius: 30 * u, boxShadow: `0 ${18 * u}px ${50 * u}px ${hexA('#000000', t.light ? 0.08 : 0.28)}` });

// ---------- tipos de cena ----------

const Titulo = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const vertical = useVertical();
  const size = fitSize(v.headline, (vertical ? 120 : 132) * u, 64 * u, vertical ? 14 : 22);
  return (
    <>
      <div style={{ position: 'absolute', right: vertical ? '-10%' : '4%', top: vertical ? '8%' : '50%', fontSize: 560 * u, opacity: 0.07, rotate: `${(frame / fps) * 2 - 8}deg`, translate: vertical ? '0 0' : '0 -50%', lineHeight: 1 }}>{v.icon || '✦'}</div>
      <Stage gap={34}>
        <Kicker text={v.kicker} />
        <Words text={v.headline} size={size} delay={4} />
        <AccentBar delay={14} />
      </Stage>
    </>
  );
};

const Lista = ({ v, D }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const vertical = useVertical();
  const items = (v.items || []).slice(0, 5);
  const span = Math.max(24, D * 0.55);
  const delays = items.map((_, i) => 14 + (i * span) / Math.max(1, items.length));
  const current = delays.filter((d) => frame >= d).length - 1;
  return (
    <Stage align="stretch" gap={26}>
      <Words text={v.headline} size={fitSize(v.headline, 74 * u, 48 * u, 26)} align="left" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 * u }}>
        {items.map((it, i) => {
          const p = soft(frame, fps, delays[i]);
          const on = i === current;
          return (
            <div key={i} style={{ ...card(t, u), display: 'flex', alignItems: 'center', gap: 26 * u, padding: `${16 * u}px ${26 * u}px`, opacity: p, translate: `${(1 - p) * -90 * u}px 0`, borderColor: on ? hexA(t.accent, 0.7) : hexA(t.ink, 0.1), background: on ? hexA(t.accent, 0.1) : hexA(t.ink, t.light ? 0.05 : 0.06) }}>
              <IconBadge icon={it.icon || String(i + 1)} size={(vertical ? 92 : 84) * u} delay={delays[i] + 2} glow={on} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 * u }}>
                <div style={{ fontSize: (vertical ? 46 : 42) * u, fontWeight: 700, lineHeight: 1.15 }}>{caseOf(t, it.label)}</div>
                {it.value ? <div style={{ fontSize: 28 * u, opacity: 0.7, lineHeight: 1.3 }}>{it.value}</div> : null}
              </div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};

function parseNumber(s) {
  const m = /^([^\d-]*)(-?[\d.,]+)(.*)$/.exec(String(s || '').trim());
  if (!m) return null;
  const raw = m[2];
  const hasComma = raw.includes(',');
  const clean = hasComma ? raw.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '') : raw;
  const n = parseFloat(clean);
  if (!Number.isFinite(n)) return null;
  const decimals = hasComma ? raw.split(',')[1].length : clean.includes('.') ? clean.split('.')[1].length : 0;
  return { prefix: m[1], n, suffix: m[3], decimals };
}

const Numero = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const num = parseNumber(v.number);
  const prog = ease(frame, 6, 6 + fps * 1.7);
  const R = 300 * u;
  const C = 2 * Math.PI * R;
  const shown = num ? `${num.prefix}${(num.n * prog).toLocaleString('pt-BR', { minimumFractionDigits: num.decimals, maximumFractionDigits: num.decimals })}${num.suffix}` : v.number;
  const p = pop(frame, fps, 2);
  const size = fitSize(shown, 190 * u, 90 * u, 7);
  return (
    <Stage gap={30}>
      <div style={{ position: 'relative', width: R * 2 + 40 * u, height: R * 2 + 40 * u, display: 'grid', placeItems: 'center' }}>
        <svg width={R * 2 + 40 * u} height={R * 2 + 40 * u} style={{ position: 'absolute', inset: 0, rotate: '-90deg' }}>
          <circle cx={R + 20 * u} cy={R + 20 * u} r={R} fill="none" stroke={hexA(t.ink, 0.1)} strokeWidth={14 * u} />
          <circle cx={R + 20 * u} cy={R + 20 * u} r={R} fill="none" stroke={t.accent} strokeWidth={14 * u} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - prog * 0.82)} />
        </svg>
        <svg width={R * 2 + 40 * u} height={R * 2 + 40 * u} style={{ position: 'absolute', inset: 0, rotate: `${(frame / fps) * 18}deg`, opacity: 0.5 }}>
          <circle cx={R + 20 * u} cy={R + 20 * u} r={R - 40 * u} fill="none" stroke={t.accent2} strokeWidth={3 * u} strokeDasharray={`${6 * u} ${18 * u}`} />
        </svg>
        <div style={{ textAlign: 'center', scale: String(0.85 + 0.15 * p), opacity: Math.min(1, p * 1.4) }}>
          <div style={{ fontSize: size, fontWeight: 800, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums', color: t.ink, fontFamily: t.headFont, lineHeight: 1 }}>{shown}</div>
        </div>
      </div>
      <Words text={v.headline} size={fitSize(v.headline, 56 * u, 36 * u, 30)} weight={600} delay={18} />
    </Stage>
  );
};

const LinhaDoTempo = ({ v, D }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const vertical = useVertical();
  const items = (v.items || []).slice(0, 5);
  const n = Math.max(1, items.length);
  const end = Math.max(30, D * 0.6);
  const prog = interpolate(frame, [10, end], [0, 1], { ...clamp, easing: EASE });
  const pos = (i) => (i + 0.5) / n;
  const at = (i) => 10 + pos(i) * (end - 10) * 0.85;
  if (vertical) {
    return (
      <Stage align="stretch" gap={30}>
        <Words text={v.headline} size={fitSize(v.headline, 70 * u, 46 * u, 20)} align="left" />
        <div style={{ position: 'relative', flex: 1 }}>
          <div style={{ position: 'absolute', left: 30 * u, top: 0, width: 6 * u, height: `${prog * 100}%`, borderRadius: 6 * u, background: `linear-gradient(${t.accent}, ${t.accent2})` }} />
          {items.map((it, i) => {
            const p = pop(frame, fps, at(i));
            return (
              <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: `${pos(i) * 100}%`, translate: '0 -50%', display: 'flex', alignItems: 'center', gap: 30 * u, opacity: Math.min(1, p * 1.4) }}>
                <div style={{ width: 66 * u, height: 66 * u, borderRadius: 99, background: t.accent, scale: String(Math.max(0, p)), boxShadow: `0 0 ${30 * u}px ${hexA(t.accent, 0.6)}`, flex: 'none' }} />
                <div><div style={{ fontSize: 50 * u, fontWeight: 800, color: t.accent }}>{it.value}</div><div style={{ fontSize: 36 * u, fontWeight: 600 }}>{caseOf(t, it.label)}</div></div>
              </div>
            );
          })}
        </div>
      </Stage>
    );
  }
  return (
    <Stage align="stretch" justify="flex-start" gap={20}>
      <Words text={v.headline} size={fitSize(v.headline, 72 * u, 46 * u, 28)} />
      <div style={{ position: 'relative', flex: 1 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 6 * u, borderRadius: 6 * u, background: hexA(t.ink, 0.12) }} />
        <div style={{ position: 'absolute', left: 0, width: `${prog * 100}%`, top: '50%', height: 6 * u, borderRadius: 6 * u, background: `linear-gradient(90deg, ${t.accent}, ${t.accent2})`, boxShadow: `0 0 ${24 * u}px ${hexA(t.accent, 0.5)}` }} />
        {items.map((it, i) => {
          const p = pop(frame, fps, at(i));
          const up = i % 2 === 0;
          return (
            <div key={i} style={{ position: 'absolute', left: `${pos(i) * 100}%`, top: '50%', width: 0 }}>
              <div style={{ position: 'absolute', left: -24 * u, top: -21 * u, width: 48 * u, height: 48 * u, borderRadius: 99, background: t.bg1, border: `${8 * u}px solid ${t.accent}`, scale: String(Math.max(0, p)), boxShadow: `0 0 ${30 * u}px ${hexA(t.accent, 0.6)}` }} />
              <div style={{ position: 'absolute', left: -170 * u, width: 340 * u, textAlign: 'center', [up ? 'bottom' : 'top']: 50 * u, opacity: Math.min(1, p * 1.3), translate: `0 ${(1 - Math.min(1, p)) * (up ? 30 : -30) * u}px` }}>
                <div style={{ fontSize: 56 * u, fontWeight: 800, color: t.accent, fontFamily: t.headFont, lineHeight: 1.1 }}>{it.value}</div>
                <div style={{ fontSize: 32 * u, fontWeight: 600, lineHeight: 1.2, marginTop: 6 * u }}>{caseOf(t, it.label)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};

const Comparacao = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const vertical = useVertical();
  const [a = { label: 'Antes', value: '', icon: '⬅️' }, b = { label: 'Depois', value: '', icon: '➡️' }] = v.items || [];
  const pa = soft(frame, fps, 6);
  const pb = soft(frame, fps, 12);
  const vs = pop(frame, fps, 20);
  const side = (it, p, dir, color) => (
    <div style={{ ...card(t, u), flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 20 * u, padding: `${40 * u}px ${30 * u}px`, opacity: p, translate: vertical ? `0 ${(1 - p) * dir * 120 * u}px` : `${(1 - p) * dir * 160 * u}px 0`, borderTop: `${8 * u}px solid ${color}` }}>
      <IconBadge icon={it.icon} size={150 * u} delay={dir < 0 ? 10 : 16} />
      <div style={{ fontSize: fitSize(it.label, 58 * u, 38 * u, 14), fontWeight: 800, lineHeight: 1.1 }}>{caseOf(t, it.label)}</div>
      {it.value ? <div style={{ fontSize: 32 * u, opacity: 0.75, lineHeight: 1.35 }}>{it.value}</div> : null}
    </div>
  );
  return (
    <Stage align="stretch" gap={30}>
      {v.headline ? <Words text={v.headline} size={fitSize(v.headline, 66 * u, 44 * u, 28)} /> : null}
      <div style={{ position: 'relative', display: 'flex', flexDirection: vertical ? 'column' : 'row', gap: (vertical ? 40 : 90) * u, alignItems: 'stretch' }}>
        {side(a, pa, -1, t.accent)}
        {side(b, pb, 1, t.accent2)}
        <div style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%', width: 120 * u, height: 120 * u, borderRadius: 99, display: 'grid', placeItems: 'center', background: t.ink, color: t.bg1, fontSize: 44 * u, fontWeight: 900, scale: String(Math.max(0, vs)), rotate: `${(1 - Math.min(1, vs)) * -90}deg`, boxShadow: `0 0 0 ${10 * u}px ${hexA(t.bg1, 0.6)}` }}>VS</div>
      </div>
    </Stage>
  );
};

const Citacao = ({ v, D }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const words = caseOf(t, v.headline).split(/\s+/).filter(Boolean);
  const end = Math.max(20, D * 0.5);
  const q = pop(frame, fps, 0);
  const size = fitSize(v.headline, 70 * u, 42 * u, 40);
  const ap = soft(frame, fps, end);
  return (
    <Stage gap={30}>
      <div style={{ fontSize: 300 * u, lineHeight: 0.6, height: 140 * u, color: t.accent, fontFamily: 'Georgia, serif', opacity: 0.9, scale: String(Math.max(0, q)) }}>“</div>
      <div style={{ fontSize: size, fontWeight: 600, fontStyle: 'italic', lineHeight: 1.3, textAlign: 'center', fontFamily: t.headFont, maxWidth: '90%' }}>
        {words.map((w, i) => {
          const s = 8 + (i * end) / words.length;
          return <span key={i} style={{ opacity: interpolate(frame, [s, s + 8], [0.12, 1], clamp) }}>{w} </span>;
        })}
      </div>
      {v.quoteAuthor ? <div style={{ fontSize: 36 * u, color: t.accent, fontWeight: 700, opacity: ap, translate: `${(1 - ap) * 40 * u}px 0` }}>— {v.quoteAuthor}</div> : null}
    </Stage>
  );
};

const Conceito = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const vertical = useVertical();
  const s = frame / fps;
  const sats = (v.items || []).map((x) => x.icon).filter(Boolean).slice(0, 5);
  const p = pop(frame, fps, 0);
  const core = (vertical ? 380 : 330) * u;
  const rx = (vertical ? 330 : 430) * u;
  const ry = (vertical ? 260 : 190) * u;
  return (
    <Stage gap={vertical ? 70 : 40}>
      <div style={{ position: 'relative', width: rx * 2 + 160 * u, height: ry * 2 + core * 0.4, display: 'grid', placeItems: 'center' }}>
        <div style={{ position: 'absolute', width: rx * 2, height: ry * 2, borderRadius: '50%', border: `${2 * u}px dashed ${hexA(t.ink, 0.14)}`, opacity: ease(frame, 4, 24) }} />
        <div style={{ translate: `0 ${(Math.sin(s * 1.6) * 12 * u).toFixed(1)}px`, scale: String(Math.max(0, p)) }}>
          <div style={{ width: core, height: core, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: core * 0.5, background: `radial-gradient(circle at 35% 30%, ${hexA(t.accent, 0.4)}, ${hexA(t.accent2, 0.15)} 72%)`, border: `${4 * u}px solid ${hexA(t.accent, 0.55)}`, boxShadow: `0 0 ${core * 0.5}px ${hexA(t.accent, 0.35)}, inset 0 0 ${core * 0.2}px ${hexA('#ffffff', 0.12)}` }}>
            <span style={{ lineHeight: 1 }}>{v.icon || '💡'}</span>
          </div>
        </div>
        {sats.map((ic, i) => {
          const a = (i / sats.length) * Math.PI * 2 + s * 0.35;
          const sp = pop(frame, fps, 10 + i * 5);
          return (
            <div key={i} style={{ position: 'absolute', left: '50%', top: '50%', translate: `${(Math.cos(a) * rx - 55 * u).toFixed(1)}px ${(Math.sin(a) * ry - 55 * u).toFixed(1)}px`, width: 110 * u, height: 110 * u, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 56 * u, background: hexA(t.ink, t.light ? 0.9 : 0.08), border: `${2 * u}px solid ${hexA(t.ink, 0.14)}`, scale: String(Math.max(0, sp)), boxShadow: `0 ${10 * u}px ${30 * u}px ${hexA('#000000', 0.25)}` }}>{ic}</div>
          );
        })}
      </div>
      <Words text={v.headline} size={fitSize(v.headline, 76 * u, 46 * u, 26)} delay={12} />
    </Stage>
  );
};

const Grafico = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = useTheme();
  const u = useU();
  const items = (v.items || []).slice(0, 6).map((it) => ({ ...it, num: parseNumber(it.value) }));
  const max = Math.max(1e-9, ...items.map((it) => Math.abs(it.num?.n || 0)));
  return (
    <Stage align="stretch" gap={34}>
      <Words text={v.headline} size={fitSize(v.headline, 70 * u, 46 * u, 28)} align="left" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 * u }}>
        {items.map((it, i) => {
          const d = 10 + i * 7;
          const g = ease(frame, d, d + fps * 1.2);
          const frac = Math.abs(it.num?.n || 0) / max;
          const lp = soft(frame, fps, d - 4);
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: `${330 * u}px 1fr`, alignItems: 'center', gap: 24 * u, opacity: lp }}>
              <div style={{ fontSize: 34 * u, fontWeight: 600, textAlign: 'right', lineHeight: 1.15 }}>{it.icon ? `${it.icon} ` : ''}{caseOf(t, it.label)}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18 * u }}>
                <div style={{ height: 58 * u, width: `${Math.max(1.5, frac * g * 82)}%`, borderRadius: 14 * u, background: `linear-gradient(90deg, ${t.accent2}, ${t.accent})`, boxShadow: `0 0 ${24 * u}px ${hexA(t.accent, 0.3)}` }} />
                <div style={{ fontSize: 38 * u, fontWeight: 800, fontVariantNumeric: 'tabular-nums', opacity: g }}>{it.num ? `${it.num.prefix}${(it.num.n * g).toLocaleString('pt-BR', { maximumFractionDigits: it.num.decimals, minimumFractionDigits: it.num.decimals })}${it.num.suffix}` : it.value}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};

const Imagem = ({ v, scene, D, index }) => {
  const frame = useCurrentFrame();
  const t = useTheme();
  const u = useU();
  const dir = index % 2 ? 1 : -1;
  return (
    <>
      <AbsoluteFill style={{ overflow: 'hidden', opacity: ease(frame, 0, 14) }}>
        <Img src={scene.image} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: String(1.06 + 0.1 * (frame / D)), translate: `${(dir * 30 * u * (frame / D)).toFixed(1)}px 0` }} />
        <AbsoluteFill style={{ background: `linear-gradient(0deg, ${hexA(t.bg1, 0.92)} 0%, ${hexA(t.bg1, 0.35)} 45%, ${hexA(t.bg1, 0.15)} 100%)` }} />
      </AbsoluteFill>
      <Stage justify="flex-end" align="flex-start" gap={20}>
        <Kicker text={v.kicker} delay={6} />
        <Words text={v.headline} size={fitSize(v.headline, 92 * u, 54 * u, 22)} align="left" delay={10} />
      </Stage>
    </>
  );
};

const TYPES = { titulo: Titulo, lista: Lista, numero: Numero, linha_do_tempo: LinhaDoTempo, comparacao: Comparacao, citacao: Citacao, conceito: Conceito, grafico: Grafico, imagem: Imagem };

// Escolhe o componente certo e cuida da saída suave da cena.
export const Scene = ({ scene, index }) => {
  const frame = useCurrentFrame();
  const D = scene.frames;
  const v = scene.visual || { type: 'conceito', headline: '' };
  let type = v.type;
  if (type === 'imagem' && !scene.image) type = 'conceito';
  if ((type === 'lista' || type === 'linha_do_tempo' || type === 'grafico') && !(v.items || []).length) type = 'titulo';
  if (type === 'comparacao' && (v.items || []).length < 2) type = 'conceito';
  if (type === 'numero' && !v.number) type = 'titulo';
  const C = TYPES[type] || Conceito;
  const out = interpolate(frame, [D - 11, D - 1], [0, 1], { ...clamp, easing: EASE });
  return (
    <AbsoluteFill style={{ opacity: 1 - out, scale: String(1 + out * 0.05), filter: out > 0.01 ? `blur(${(out * 12).toFixed(1)}px)` : undefined }}>
      <C v={v} scene={scene} D={D} index={index} />
    </AbsoluteFill>
  );
};
