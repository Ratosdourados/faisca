// Modo "story": cena cinematográfica com cenário em camadas (paralaxe),
// personagens em silhueta animados por rig, planos de câmera com cortes,
// movimentos e transições. Usado quando scene.story existe.
import { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { hexA, useTheme } from './anim.js';
import { buildTimeline, clamp01, Figure, normalizeCast, RIG_CSS, Shadow, smooth, stateAt } from './Character.jsx';
import { buildShots, cameraAt } from './Camera.js';
import { Ambient, boltPath, flashAt, FRONT_DEPTH, Grade, Grain, parallax, sanitizeSvg, starsSvg, strikesFor } from './Setting.jsx';

export const LOOK_DEFAULTS = { silhouette: 'solid', outline: '#07080c', grade: 'none', grain: true, letterbox: false, vignette: true, depthBlur: true, cameraEnergy: 0.5, avgShotSec: 4 };
export const TRANS_LEN = { fade: 14, dip_black: 16, whip_left: 10, whip_right: 10, zoom_through: 14, iris: 18 };
export const TAIL_TRANSITIONS = ['fade', 'whip_left', 'whip_right', 'zoom_through', 'iris'];

// Transformação CSS de um plano do mundo (1920x1080) com profundidade d.
function planeTf(cam, d, W, H, base, rockDeg) {
  const p = parallax(d);
  let Zd = cam.Z ** p * (p < 1 ? cam.bgZoom ** (1 - p) : 1);
  const Cx = 960 + (cam.cx - 960) * p + cam.orbit * (1 - p);
  const Cy = 540 + (cam.cy - 540) * p;
  if (p <= 1) { // garante que o plano cubra a tela (sem bordas vazias)
    const need = Math.max(W / 2 / (base * Math.max(1, Math.min(Cx, 1920 - Cx))), H / 2 / (base * Math.max(1, Math.min(Cy, 1080 - Cy))));
    Zd = Math.max(Zd, need);
  }
  if (rockDeg) Zd *= 1 + Math.abs(rockDeg) * 0.04;
  const k = Zd * base;
  let tf = `translate(${(W / 2 - Cx * k).toFixed(2)}px,${(H / 2 - Cy * k).toFixed(2)}px) scale(${k.toFixed(5)})`;
  if (rockDeg) tf += ` translate(960px,800px) rotate(${rockDeg.toFixed(3)}deg) translate(-960px,-800px)`;
  return { tf, k, Cx, Cy };
}

const Plane = ({ tf, children, style }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transformOrigin: '0 0', transform: tf, ...style }}>{children}</div>
);
const SvgPlane = ({ html }) => (
  <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0, overflow: 'visible' }} dangerouslySetInnerHTML={{ __html: html }} />
);

export const StoryScene = ({ scene, index, frames, nextIn }) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const theme = useTheme();
  const look = { ...LOOK_DEFAULTS, ...(theme?.look || {}) };
  const st = scene.story || {};
  const setting = st.setting || {};
  const u = Math.min(W, H) / 1080;
  const base = Math.max(W / 1920, H / 1080);
  const vertical = H > W;
  const dur = frames / fps;
  const t = frame / fps;
  const seed = `story${index}`;
  const groundY = (Number(setting.ground) || 0.86) * 1080;
  const light = setting.light || '#ffd9a0';
  const lightX = (typeof setting.lightX === 'number' ? setting.lightX : 0.3) * 1920;
  const sky = Array.isArray(setting.sky) && setting.sky.length ? setting.sky : [theme?.bg1 || '#0b1220', theme?.bg2 || '#1d2a44'];
  const fx = Array.isArray(st.fx) ? st.fx : [];

  const layers = useMemo(() => (Array.isArray(setting.layers) ? setting.layers : [])
    .map((l) => ({ depth: clamp01(Number(l.depth) || 0), svg: sanitizeSvg(l.svg), drift: Number(l.drift) || 0 }))
    .filter((l) => l.svg)
    .sort((a, b) => a.depth - b.depth), [setting.layers]);
  const cast = useMemo(() => normalizeCast(st.cast, index + 1), [st.cast, index]);
  const timelines = useMemo(() => cast.map((c) => buildTimeline(c, dur)), [cast, dur]);
  const shots = useMemo(() => buildShots(st.shots, frames, fps, look, cast), [st.shots, frames, fps, look.avgShotSec, cast]);
  const strikes = useMemo(() => strikesFor(seed, frames, fps, fx), [seed, frames, fps, fx.join()]);
  const bolts = useMemo(() => strikes.map((s, i) => boltPath(`${seed}b${i}`, s.x)), [strikes, seed]);
  const stars = useMemo(() => (setting.ambient === 'stars' ? starsSvg(seed) : ''), [setting.ambient, seed]);

  const groundOf = (c) => (typeof c.y === 'number' ? c.y * 1080 : groundY);
  const states = cast.map((c, i) => stateAt(c, timelines[i], t));
  const lagStates = cast.map((c, i) => stateAt(c, timelines[i], Math.max(0, t - 0.22)));

  const fb = Math.min(frame, frames - 1);
  const shot = shots.find((s) => fb >= s.start && fb < s.end) || shots[shots.length - 1];
  const flash = flashAt(frame, strikes, fx);
  const thunder = strikes.reduce((a, s) => { const k = frame - s.at - 4; return k >= 0 && k < 24 ? Math.max(a, (1 - k / 24) ** 2) : a; }, 0);
  const rockAmp = Number(setting.rock) || 0;
  const cam = cameraAt({ shot, f: frame, fps, W, H, base, look: { ...look, rock: rockAmp }, states, lagStates, cast, groundY, seed: index * 3.1, shake: thunder * 0.6, safe: !vertical && look.letterbox ? Math.max(0, (H - W / 2.39) / 2 / H) : 0 });
  const rock = rockAmp ? rockAmp * (2.2 * Math.sin(t * 0.9 + index) + 0.8 * Math.sin(t * 1.7)) : 0;
  const rockFar = rock; const rockNear = rock * 0.22;

  const blurFor = (d) => {
    if (!look.depthBlur) return 0;
    if (d > 0.86) return Math.min(10, (d - 0.84) * 40) * u * Math.sqrt(cam.Z);
    if (d >= 0.6) return 0;
    const close = Math.max(0, cam.Z - 1.4);
    return Math.min(9, ((0.6 - d) / 0.6) * (0.6 + 2.2 * close)) * u;
  };

  const mode = ['solid', 'flat', 'outlined'].includes(look.silhouette) ? look.silhouette : 'solid';
  const rimColor = flash > 0.3 ? '#ffffff' : light;
  const hideIdx = cam.ots && cam.ots.other >= 0 ? cam.ots.other : -1;
  const order = cast.map((c, i) => i).sort((a, b) => groundOf(cast[a]) - groundOf(cast[b]) || a - b);
  const stage = planeTf(cam, 0.75, W, H, base, rockNear);
  const panPx = (cam.cx - 960) * base * cam.Z;
  const hazeCol = sky[sky.length - 1];

  const back = layers.filter((l) => l.depth <= FRONT_DEPTH);
  const front = layers.filter((l) => l.depth > FRONT_DEPTH);
  const renderLayer = (l, i) => {
    const r = l.depth < 0.5 ? rockFar * (1 - l.depth) : rockNear;
    const { tf } = planeTf(cam, l.depth, W, H, base, r);
    const b = blurFor(l.depth);
    const drift = l.drift ? `translate(${((l.drift * t) % 1920).toFixed(1)}px,0)` : '';
    return (
      <Plane key={`${l.depth}-${i}`} tf={tf} style={b > 0.3 ? { filter: `blur(${b.toFixed(1)}px)` } : undefined}>
        <div style={{ position: 'absolute', inset: 0, transform: drift || undefined }}><SvgPlane html={l.svg} /></div>
      </Plane>
    );
  };

  // ---------- transições ----------
  const tin = scene.story?.transitionIn || 'cut';
  const T = TRANS_LEN[tin] || 0;
  let wrap = {}; let blackIn = 0; let blackOut = 0;
  if (T && frame < T) {
    const k = smooth(frame / T);
    if (tin === 'fade') wrap.opacity = k;
    if (tin === 'dip_black') blackIn = 1 - frame / T;
    if (tin === 'whip_left' || tin === 'whip_right') {
      const dir = tin === 'whip_left' ? -1 : 1;
      const e = 1 - (1 - frame / T) ** 3;
      wrap.transform = `translateX(${(dir * (1 - e) * W).toFixed(1)}px)`;
      wrap.filter = `blur(${((1 - e) * 26 * u).toFixed(1)}px)`;
    }
    if (tin === 'zoom_through') { wrap.transform = `scale(${(1.35 - 0.35 * k).toFixed(4)})`; wrap.opacity = clamp01(frame / (T * 0.6)); }
    if (tin === 'iris') wrap.clipPath = `circle(${(k * 78).toFixed(2)}% at 50% 50%)`;
  }
  if (frame >= frames && nextIn && TRANS_LEN[nextIn]) {
    const k = (frame - frames) / TRANS_LEN[nextIn];
    const e = k ** 2.2;
    if (nextIn === 'whip_left' || nextIn === 'whip_right') {
      const dir = nextIn === 'whip_left' ? 1 : -1; // a cena antiga sai para o lado oposto
      wrap.transform = `translateX(${(dir * e * W).toFixed(1)}px)`;
      wrap.filter = `blur(${(e * 26 * u).toFixed(1)}px)`;
    }
    if (nextIn === 'zoom_through') { wrap.transform = `scale(${(1 + 1.4 * e).toFixed(4)})`; wrap.filter = `blur(${(e * 14 * u).toFixed(1)}px)`; }
  }
  if (nextIn === 'dip_black' && frame > frames - 9) blackOut = clamp01((frame - (frames - 9)) / 8);

  const svgVars = { '--sil': look.outline || '#07080c', '--rim': rimColor, '--ol': look.outline || '#07080c' };
  const box = vertical ? 0 : look.letterbox ? (H - W / 2.39) / 2 : 0;

  // ombro em primeiro plano (over the shoulder)
  let ots = null;
  if (hideIdx >= 0) {
    const o = states[hideIdx];
    const k = (Math.min(W, H) / 400) * 1.45 * Math.min(1.25, o.s);
    const side = cam.ots.side;
    const fakeSt = { ...o, x: 0, face: -side, pose: { ...o.pose, lift: 0, rot: 0, dy: Math.min(o.pose.dy, 20) } };
    ots = (
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, filter: look.depthBlur ? `blur(${(4 * u).toFixed(1)}px)` : undefined, ...svgVars }}>
        <g transform={`translate(${(side < 0 ? W * 0.1 : W * 0.9).toFixed(1)},${(H * 0.64 + 290 * k).toFixed(1)}) scale(${k.toFixed(4)})`}>
          <Figure c={cast[hideIdx]} st={fakeSt} groundY={0} mode="solid" rimDx={(-side * 2.2) / (k * 0.6)} rimDy={-1.6 / (k * 0.6)} />
        </g>
      </svg>
    );
  }

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <style>{RIG_CSS}</style>
      <AbsoluteFill style={{ overflow: 'hidden', ...wrap }}>
        <AbsoluteFill style={{ transform: `${cam.tilt ? `perspective(${(1500 * u).toFixed(0)}px) rotateX(${cam.tilt}deg) ` : ''}rotate(${cam.roll.toFixed(3)}deg)`, transformOrigin: '50% 50%' }}>
          {/* céu */}
          <Plane tf={planeTf(cam, 0.02, W, H, base, 0).tf}>
            <div style={{ position: 'absolute', left: -1920, top: -1080, width: 1920 * 3, height: 1080 * 3, background: `linear-gradient(180deg, ${sky[0]} 0%, ${sky[0]} 33.3%, ${sky[1] || sky[0]} 55%, ${sky[2] || sky[1] || sky[0]} 66.6%, ${sky[2] || sky[1] || sky[0]} 100%)` }} />
            {stars ? <SvgPlane html={stars} /> : null}
          </Plane>
          {flash > 0 ? (
            <>
              <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${((W / 2 + ((strikes[0]?.x || 960) - cam.cx) * base * 0.6) / W * 100).toFixed(1)}% 10%, rgba(235,240,255,${(0.95 * flash).toFixed(3)}) 0%, rgba(160,175,220,${(0.55 * flash).toFixed(3)}) 45%, rgba(90,100,140,${(0.3 * flash).toFixed(3)}) 100%)` }} />
              <Plane tf={planeTf(cam, 0.05, W, H, base, rockFar).tf}>
                <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, overflow: 'visible', opacity: flash > 0.25 ? 1 : 0 }}>
                  {bolts.map((b, i) => (frame - strikes[i].at >= 0 && frame - strikes[i].at < 5 ? (
                    <g key={i} fill="none" strokeLinejoin="round">
                      <path d={b.d} stroke="rgba(190,205,255,0.5)" strokeWidth={14} />
                      <path d={b.d} stroke="#fff" strokeWidth={4} />
                      <path d={b.br} stroke="#fff" strokeWidth={2} />
                    </g>
                  ) : null))}
                </svg>
              </Plane>
            </>
          ) : null}
          {back.map((l, i) => (
            <div key={`b${i}`}>
              {renderLayer(l, i)}
              {l.depth < 0.6 ? <AbsoluteFill style={{ background: hexA(hazeCol, (0.2 * (0.6 - l.depth)) / 0.6) }} /> : null}
            </div>
          ))}
          {/* luz principal (poça de luz) */}
          <AbsoluteFill style={{ mixBlendMode: 'screen', opacity: 0.32 + 0.4 * flash, background: `radial-gradient(ellipse 55% 70% at ${((W / 2 + (lightX - cam.cx) * base * cam.Z * 0.7) / W * 100).toFixed(1)}% ${(Number(setting.lightY ?? 0.15) * 100).toFixed(0)}%, ${hexA(light, 0.75)} 0%, ${hexA(light, 0.18)} 45%, transparent 75%)` }} />
          {setting.shafts ? <Shafts W={W} H={H} t={t} light={light} x={(W / 2 + (lightX - cam.cx) * base * cam.Z * 0.7)} /> : null}
          {/* elenco */}
          <Plane tf={stage.tf}>
            <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0, overflow: 'visible', ...svgVars }}>
              <defs>
                <radialGradient id="fsShadow"><stop offset="0" stopColor="#000" stopOpacity="0.85" /><stop offset="0.6" stopColor="#000" stopOpacity="0.35" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
              </defs>
              {order.map((i) => (i === hideIdx ? null : <Shadow key={`s${i}`} st={states[i]} groundY={groundOf(cast[i])} strength={0.6} />))}
              {order.map((i) => (i === hideIdx ? null : (
                <Figure key={`c${i}`} c={cast[i]} st={states[i]} groundY={groundOf(cast[i])} mode={mode} rimDx={((lightX > states[i].x ? 1 : -1) * (flash > 0.3 ? 4 : 2.6)) / cam.Z ** 0.75} rimDy={-2 / cam.Z ** 0.75} />
              )))}
            </svg>
          </Plane>
          {front.map((l, i) => renderLayer(l, i + 100))}
          {setting.ambient && setting.ambient !== 'none' && setting.ambient !== 'stars' ? (
            <Ambient kind={setting.ambient} seed={seed} t={t} W={W} H={H} u={u} pan={panPx} light={light} slow={fx.includes('slowmo_dust')} />
          ) : null}
          {fx.includes('slowmo_dust') && setting.ambient !== 'dust' ? <Ambient kind="dust" seed={`${seed}d`} t={t} W={W} H={H} u={u} pan={panPx} light={light} slow /> : null}
          {ots}
        </AbsoluteFill>
        {flash > 0 ? <AbsoluteFill style={{ background: '#eef2ff', opacity: 0.22 * flash, mixBlendMode: 'screen' }} /> : null}
        <Grade grade={look.grade} />
        {look.vignette ? <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(0,0,0,0.62) 100%)' }} /> : null}
        {look.grain ? <Grain frame={frame} seed={index} /> : null}
      </AbsoluteFill>
      {box > 0 ? (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: box, background: '#000' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: box, background: '#000' }} />
        </>
      ) : null}
      {blackIn > 0 ? <AbsoluteFill style={{ background: '#000', opacity: blackIn }} /> : null}
      {blackOut > 0 ? <AbsoluteFill style={{ background: '#000', opacity: blackOut }} /> : null}
    </AbsoluteFill>
  );
};

// Fachos de luz (god rays) partindo da fonte de luz.
const Shafts = ({ W, H, t, light, x }) => (
  <AbsoluteFill style={{ mixBlendMode: 'screen', overflow: 'hidden' }}>
    {[-26, -12, 4, 17].map((a, i) => (
      <div
        key={i}
        style={{
          position: 'absolute', left: x - W * 0.06, top: -H * 0.1, width: W * (0.08 + 0.03 * (i % 2)), height: H * 1.5,
          transformOrigin: '50% 0', transform: `rotate(${(a + 2.5 * Math.sin(t * 0.4 + i)).toFixed(2)}deg)`,
          background: `linear-gradient(180deg, ${hexA(light, 0.22)} 0%, ${hexA(light, 0.07)} 55%, transparent 90%)`,
          opacity: 0.6 + 0.4 * Math.sin(t * 0.7 + i * 2),
        }}
      />
    ))}
  </AbsoluteFill>
);
