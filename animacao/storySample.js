// Amostra do modo "story": mini-história em 2 cenas (convés na tempestade e
// cabine do capitão). Serve para o Studio e para a prévia de aprovação de
// formatos (renderStoryPreview). Cenários desenhados à mão em SVG 1920x1080,
// em camadas com profundidade; dois personagens com o esqueleto padrão.

// gerador determinístico simples (para nuvens, ondas e tábuas)
const lcg = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const f1 = (n) => n.toFixed(1);

// ---------------- personagens ----------------
const SKIN = '#d8a982';
export const SAILOR = {
  name: 'Tomás',
  color: '#3d5a80',
  parts: {
    head: `<path d="M-8,6 L-8,-14 L9,-14 L9,6Z" fill="#c99a76"/>
<path d="M-30,-46 Q-38,-24 -22,-14 L-12,-30Z" fill="#3b2a1e"/>
<ellipse cx="3" cy="-43" rx="30" ry="33" fill="${SKIN}"/>
<path d="M29,-52 Q43,-40 30,-34Z" fill="${SKIN}"/>
<path d="M14,-22 Q22,-18 28,-24" fill="none" stroke="#9c6a4c" stroke-width="2.5"/>
<ellipse cx="-4" cy="-41" rx="6" ry="9" fill="#c4906b"/>
<circle cx="19" cy="-46" r="3.4" fill="#1b1b1b"/>
<path d="M12,-56 L26,-54" stroke="#3b2a1e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
<path d="M-31,-50 Q-32,-88 3,-88 Q36,-88 35,-52Z" fill="#8b2e2e"/>
<rect x="-33" y="-58" width="70" height="12" rx="5" fill="#6e2222"/>
<circle cx="-6" cy="-90" r="8" fill="#a33a3a"/>`,
    torso: `<path d="M-27,8 Q-28,-2 -14,-2 L16,-2 Q30,-2 29,10 L26,136 Q0,144 -24,136Z" fill="#e8e2d4"/>
<path d="M-27,28 L28,28 M-26,50 L28,50 M-25,72 L27,72 M-25,94 L27,94" stroke="#3d5a80" stroke-width="9" fill="none"/>
<path d="M-20,2 Q-14,-4 -10,10 L-18,136 L-24,136Z" fill="#4a3a2a"/>
<path d="M-18,0 Q2,14 22,0 L21,13 Q2,24 -16,13Z" fill="#c8553d"/>
<path d="M12,9 L24,46 L14,48 L6,13Z" fill="#b2452f"/>
<rect x="-26" y="118" width="54" height="13" rx="2" fill="#3a2a1c"/>
<rect x="6" y="119" width="12" height="11" rx="2" fill="none" stroke="#c9a227" stroke-width="2.5"/>`,
    armL: `<rect x="-10" y="-8" width="20" height="64" rx="9" fill="#e8e2d4"/>
<path d="M-10,14 L10,14 M-10,34 L10,34" stroke="#3d5a80" stroke-width="7"/>
<rect x="-11" y="46" width="22" height="10" rx="4" fill="#d8d0bf"/>
<rect x="-8" y="52" width="16" height="58" rx="8" fill="${SKIN}"/>
<ellipse cx="1" cy="115" rx="10" ry="12" fill="${SKIN}"/>`,
    armR: `<rect x="-10" y="-8" width="20" height="64" rx="9" fill="#e8e2d4"/>
<path d="M-10,14 L10,14 M-10,34 L10,34" stroke="#3d5a80" stroke-width="7"/>
<rect x="-11" y="46" width="22" height="10" rx="4" fill="#d8d0bf"/>
<rect x="-8" y="52" width="16" height="58" rx="8" fill="${SKIN}"/>
<ellipse cx="1" cy="115" rx="10" ry="12" fill="${SKIN}"/>`,
    legL: `<path d="M-14,-10 L14,-10 L12,124 L-11,124Z" fill="#2f3b4c"/>
<rect x="-13" y="114" width="26" height="12" rx="3" fill="#3c4a5e"/>
<path d="M-12,124 L12,124 L14,134 L30,139 Q35,150 24,150 L-12,150Z" fill="#2a1d14"/>`,
    legR: `<path d="M-14,-10 L14,-10 L12,124 L-11,124Z" fill="#2f3b4c"/>
<rect x="-13" y="114" width="26" height="12" rx="3" fill="#3c4a5e"/>
<path d="M-12,124 L12,124 L14,134 L30,139 Q35,150 24,150 L-12,150Z" fill="#2a1d14"/>`,
  },
};

const CSKIN = '#c98f6b';
export const CAPTAIN = {
  name: 'Capitão Ferro',
  color: '#2b2440',
  parts: {
    head: `<path d="M-9,6 L-9,-14 L10,-14 L10,6Z" fill="#b88060"/>
<path d="M-28,-52 Q-48,-30 -40,-4 Q-34,6 -26,-6 L-22,-30Z" fill="#4a4a4e"/>
<ellipse cx="3" cy="-42" rx="31" ry="34" fill="${CSKIN}"/>
<path d="M29,-54 Q48,-38 31,-31Z" fill="${CSKIN}"/>
<path d="M-16,-36 Q-14,10 12,8 Q36,4 33,-28 Q22,-20 10,-25 Q-2,-20 -16,-36Z" fill="#6b6b70"/>
<path d="M8,-30 Q20,-36 34,-28 Q22,-24 8,-30Z" fill="#55555a"/>
<ellipse cx="-4" cy="-42" rx="6" ry="9" fill="#b07a58"/>
<circle cx="18" cy="-48" r="3.4" fill="#141414"/>
<path d="M8,-60 L28,-55" stroke="#55555a" stroke-width="5.5" fill="none" stroke-linecap="round"/>
<path d="M-52,-64 Q2,-48 54,-66 Q46,-78 32,-74 Q4,-110 -28,-76 Q-44,-78 -52,-64Z" fill="#1c1a24"/>
<path d="M-50,-64 Q2,-50 52,-66" fill="none" stroke="#c9a227" stroke-width="3"/>
<circle cx="-4" cy="-84" r="5" fill="#c9a227"/>`,
    torso: `<path d="M-32,10 Q-34,-2 -16,-2 L18,-2 Q34,-2 33,10 L36,150 L44,212 L-42,212 L-34,150Z" fill="#2b2440"/>
<path d="M2,-2 L17,-2 L15,138 L4,138Z" fill="#7a2a2a"/>
<path d="M17,-2 L26,40 L14,60Z" fill="#3a3256"/>
<circle cx="22" cy="34" r="3.5" fill="#c9a227"/><circle cx="22" cy="60" r="3.5" fill="#c9a227"/><circle cx="22" cy="86" r="3.5" fill="#c9a227"/><circle cx="22" cy="112" r="3.5" fill="#c9a227"/>
<rect x="-35" y="118" width="72" height="15" rx="2" fill="#2a1a10"/>
<rect x="0" y="117" width="18" height="17" rx="2" fill="none" stroke="#c9a227" stroke-width="3"/>
<path d="M-34,150 L-30,212 M36,150 L40,212" stroke="#1e1a30" stroke-width="3" fill="none"/>
<path d="M-20,-4 Q-38,-8 -40,12 L-20,14Z" fill="#c9a227"/>
<path d="M-6,0 Q0,10 8,0 L6,16 L-4,16Z" fill="#e8e2d4"/>`,
    armL: `<path d="M-14,-8 L14,-8 L12,98 L-12,98Z" fill="#2b2440"/>
<rect x="-14" y="86" width="28" height="18" rx="3" fill="#7a2a2a"/>
<path d="M-14,88 L14,88" stroke="#c9a227" stroke-width="2.5"/>
<ellipse cx="1" cy="115" rx="11" ry="12" fill="${CSKIN}"/>`,
    armR: `<path d="M-14,-8 L14,-8 L12,98 L-12,98Z" fill="#2b2440"/>
<rect x="-14" y="86" width="28" height="18" rx="3" fill="#7a2a2a"/>
<path d="M-14,88 L14,88" stroke="#c9a227" stroke-width="2.5"/>
<ellipse cx="1" cy="115" rx="11" ry="12" fill="${CSKIN}"/>`,
    legL: `<path d="M-15,-10 L15,-10 L13,72 L-12,72Z" fill="#cbbf9f"/>
<path d="M-14,66 L14,66 L13,134 L33,140 Q37,150 26,150 L-14,150Z" fill="#141010"/>
<rect x="-17" y="60" width="34" height="16" rx="4" fill="#221a17"/>`,
    legR: `<path d="M-15,-10 L15,-10 L13,72 L-12,72Z" fill="#cbbf9f"/>
<path d="M-14,66 L14,66 L13,134 L33,140 Q37,150 26,150 L-14,150Z" fill="#141010"/>
<rect x="-17" y="60" width="34" height="16" rx="4" fill="#221a17"/>`,
  },
};

// ---------------- cena 1: convés na tempestade ----------------
function clouds(seed, y0, y1, n, cols) {
  const r = lcg(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = -200 + r() * 2320; const y = y0 + r() * (y1 - y0); const w = 160 + r() * 340; const h = 50 + r() * 90;
    const c = cols[Math.floor(r() * cols.length)];
    s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(h)}" fill="${c}" opacity="${(0.55 + r() * 0.45).toFixed(2)}"/>`;
    s += `<ellipse cx="${f1(x + w * 0.3)}" cy="${f1(y - h * 0.45)}" rx="${f1(w * 0.55)}" ry="${f1(h * 0.7)}" fill="${c}" opacity="0.8"/>`;
  }
  return s;
}
function crests(seed, yTop, yBot, rows, color, op) {
  const r = lcg(seed);
  let s = '';
  for (let k = 0; k < rows; k++) {
    const p = k / (rows - 1);
    const y = yTop + (yBot - yTop) * p * p;
    const per = 6 + Math.round(p * 6);
    for (let i = 0; i < 14 - per / 2; i++) {
      const x = -150 + r() * 2220; const w = 30 + p * 140 + r() * 60;
      s += `<path d="M${f1(x)},${f1(y)} q${f1(w / 2)},${f1(-4 - p * 10)} ${f1(w)},0" fill="none" stroke="${color}" stroke-width="${f1(1 + p * 3)}" opacity="${op}"/>`;
    }
  }
  return s;
}
function planks(y0, y1, n, color) {
  let s = '';
  for (let i = 0; i <= n; i++) {
    const xb = -400 + (i / n) * 2720; const xt = 960 + (xb - 960) * 0.55;
    s += `<path d="M${f1(xt)},${y0} L${f1(xb)},${y1}" stroke="${color}" stroke-width="3" fill="none"/>`;
  }
  return s;
}

const DECK_SKY = `<g>
<defs><radialGradient id="s1moon"><stop offset="0" stop-color="#e6eefa" stop-opacity="0.55"/><stop offset="1" stop-color="#e6eefa" stop-opacity="0"/></radialGradient></defs>
<circle cx="1390" cy="180" r="260" fill="url(#s1moon)"/>
<circle cx="1390" cy="180" r="54" fill="#dfe7f2" opacity="0.8"/>
${clouds(11, 40, 520, 26, ['#0f1522', '#151d2d', '#1b2436', '#0b0f19'])}
<path d="M1180,170 Q1390,120 1600,190 Q1500,230 1380,215 Q1260,230 1180,170Z" fill="#232d42" opacity="0.85"/>
<path d="M1240,250 Q1400,205 1560,255" fill="none" stroke="#6f84a6" stroke-width="3" opacity="0.6"/>
</g>`;

const DECK_FARSEA = `<g>
<defs><linearGradient id="s1sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141e2e"/><stop offset="1" stop-color="#05080e"/></linearGradient></defs>
<rect x="-300" y="640" width="2520" height="600" fill="url(#s1sea)"/>
<path d="M-300,640 L2220,640" stroke="#3b4c69" stroke-width="2" opacity="0.7"/>
<path d="M1290,640 L1490,640 L1440,700 L1340,700Z" fill="#8aa0c4" opacity="0.12"/>
${crests(21, 648, 900, 9, '#4a5d7e', 0.55)}
<g transform="translate(330,640)"><path d="M-60,0 L60,0 L48,12 L-48,12Z" fill="#070a10"/><path d="M-4,0 L-4,-70 M14,0 L14,-52" stroke="#070a10" stroke-width="4"/><path d="M-2,-66 L30,-20 L-2,-20Z M16,-50 L40,-14 L16,-14Z" fill="#0b0f17"/><circle cx="-40" cy="-4" r="3" fill="#ffcf7a"/></g>
<g transform="translate(1690,640)"><path d="M-90,0 Q-40,-50 0,-40 Q50,-60 110,0Z" fill="#06090f"/><path d="M-10,-40 L-6,-150 L12,-150 L16,-40Z" fill="#0a0e16"/><rect x="-12" y="-170" width="30" height="22" fill="#0a0e16"/><circle cx="3" cy="-160" r="7" fill="#ffe3a0"/><path d="M3,-160 L-420,-230 L-420,-110Z" fill="#ffe3a0" opacity="0.07"/></g>
</g>`;

const DECK_SWELL = `<g>
<path d="M-300,760 C-120,690 40,700 200,745 C360,790 470,700 640,690 C820,680 900,770 1080,760 C1260,750 1330,680 1520,690 C1700,700 1800,770 2220,730 L2220,1200 L-300,1200Z" fill="#0a111c"/>
<path d="M-300,760 C-120,690 40,700 200,745 C360,790 470,700 640,690 C820,680 900,770 1080,760 C1260,750 1330,680 1520,690 C1700,700 1800,770 2220,730" fill="none" stroke="#6b7fa3" stroke-width="3" opacity="0.55"/>
<path d="M560,700 q40,-18 90,-6 q-30,4 -50,16Z M1460,694 q50,-20 100,-4 q-36,2 -56,14Z" fill="#a9bad6" opacity="0.5"/>
${crests(31, 780, 1000, 6, '#3d4f6e', 0.5)}
</g>`;

function shrouds(x0, x1, yTop, yBot, n) {
  let s = '';
  for (let i = 0; i < n; i++) { const xb = x0 + ((x1 - x0) * i) / (n - 1); s += `<path d="M1250,${yTop} L${f1(xb)},${yBot}" stroke="#0b0907" stroke-width="3" fill="none"/>`; }
  for (let k = 1; k < 9; k++) { const p = k / 9; const y = yTop + (yBot - yTop) * p; const a = 1250 + (x0 - 1250) * p; const b = 1250 + (x1 - 1250) * p; s += `<path d="M${f1(a)},${f1(y)} L${f1(b)},${f1(y)}" stroke="#0b0907" stroke-width="2" fill="none" opacity="0.8"/>`; }
  return s;
}
const DECK_SHIP = `<g>
<defs><radialGradient id="s1lamp"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.95"/><stop offset="0.3" stop-color="#ff9e3d" stop-opacity="0.35"/><stop offset="1" stop-color="#ff9e3d" stop-opacity="0"/></radialGradient></defs>
${shrouds(1030, 1470, 60, 780, 6)}
<path d="M1232,-200 L1268,-200 L1274,800 L1226,800Z" fill="#120d0a"/>
<path d="M1236,-200 L1242,800" stroke="#2c2219" stroke-width="3"/>
<rect x="940" y="110" width="620" height="18" rx="6" fill="#120d0a"/>
<path d="M950,128 Q1000,170 1060,140 Q1120,176 1190,140 Q1250,180 1310,140 Q1380,178 1440,140 Q1500,172 1550,128Z" fill="#2a2a2c"/>
<path d="M950,128 Q1000,170 1060,140 Q1120,176 1190,140 Q1250,180 1310,140 Q1380,178 1440,140 Q1500,172 1550,128" fill="none" stroke="#56606f" stroke-width="2" opacity="0.6"/>
<rect x="1010" y="360" width="480" height="16" rx="6" fill="#120d0a"/>
<path d="M1018,376 Q1080,420 1150,388 Q1250,430 1340,388 Q1420,420 1482,376Z" fill="#26262a"/>
<path d="M940,119 L700,420 M1560,119 L1800,640" stroke="#0b0907" stroke-width="2.5"/>
<path d="M700,330 L700,420" stroke="#0b0907" stroke-width="2"/>
<circle cx="700" cy="455" r="150" fill="url(#s1lamp)"/>
<path d="M684,420 L716,420 L720,432 L712,480 L688,480 L680,432Z" fill="#1a120c"/>
<rect x="688" y="434" width="24" height="40" fill="#ffcc66"/>
<path d="M686,480 L714,480 L706,492 L694,492Z" fill="#1a120c"/>
<path d="M0,560 L420,560 L440,600 L440,800 L0,800Z" fill="#17110c"/>
<path d="M0,560 L420,560 L440,600 L0,600Z" fill="#221912"/>
<rect x="120" y="640" width="90" height="160" rx="6" fill="#0c0806"/>
<rect x="130" y="652" width="70" height="140" rx="4" fill="#ffb85c" opacity="0.85"/>
<path d="M130,652 L200,652 L200,792 L130,792Z" fill="none" stroke="#3a2a1c" stroke-width="6"/>
<path d="M165,652 L165,792 M130,722 L200,722" stroke="#3a2a1c" stroke-width="4"/>
<rect x="280" y="640" width="70" height="50" rx="4" fill="#ffb85c" opacity="0.6"/>
<path d="M315,640 L315,690 M280,665 L350,665" stroke="#2a1d14" stroke-width="4"/>
<g transform="translate(520,600)"><circle r="62" fill="none" stroke="#1a120c" stroke-width="10"/><circle r="14" fill="#1a120c"/>${Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `<path d="M0,0 L${f1(Math.cos(a) * 84)},${f1(Math.sin(a) * 84)}" stroke="#1a120c" stroke-width="8" stroke-linecap="round"/>`; }).join('')}<rect x="-8" y="0" width="16" height="200" fill="#120d0a"/></g>
</g>`;

const DECK_DECK = `<g>
<path d="M-300,770 L2220,770 L2220,905 L-300,905Z" fill="#1a130d"/>
<path d="M-300,770 L2220,770" stroke="#3a2c20" stroke-width="16"/>
<path d="M-300,770 L2220,770" stroke="#5c4a39" stroke-width="3" opacity="0.6"/>
${Array.from({ length: 40 }, (_, i) => `<rect x="${-280 + i * 64}" y="778" width="14" height="80" rx="3" fill="#0f0b07"/>`).join('')}
<path d="M-300,858 L2220,858 L2220,905 L-300,905Z" fill="#140f0a"/>
<path d="M-300,905 L2220,905 L2420,1300 L-500,1300Z" fill="#241a12"/>
${planks(905, 1300, 26, '#120d09')}
<path d="M-300,960 L2220,960 M-320,1040 L2240,1040" stroke="#120d09" stroke-width="2" opacity="0.6"/>
<path d="M600,980 L1300,980 M300,1050 L900,1050" stroke="#7489ad" stroke-width="3" opacity="0.18"/>
<g transform="translate(1560,905)"><path d="M-60,0 Q-70,-80 -60,-160 L60,-160 Q70,-80 60,0Z" fill="#2a1c12"/><path d="M-64,-40 L64,-40 M-66,-120 L66,-120" stroke="#0e0a07" stroke-width="9"/><path d="M-20,-160 L-24,0 M22,-160 L26,0" stroke="#1a120b" stroke-width="3"/><ellipse cx="0" cy="-160" rx="60" ry="12" fill="#3a2a1c"/></g>
<g transform="translate(1680,905)"><path d="M-50,0 Q-58,-66 -50,-132 L50,-132 Q58,-66 50,0Z" fill="#24180f"/><path d="M-54,-34 L54,-34 M-56,-100 L56,-100" stroke="#0e0a07" stroke-width="8"/></g>
<g transform="translate(1810,905)"><rect x="-70" y="-120" width="140" height="120" fill="#2e2216"/><path d="M-70,-120 L70,0 M70,-120 L-70,0" stroke="#1a120b" stroke-width="8"/><rect x="-70" y="-120" width="140" height="120" fill="none" stroke="#1a120b" stroke-width="8"/></g>
<g transform="translate(360,935)"><ellipse rx="110" ry="30" fill="#3a2e22"/><ellipse rx="80" ry="21" fill="none" stroke="#1a140d" stroke-width="6"/><ellipse rx="50" ry="13" fill="none" stroke="#1a140d" stroke-width="6"/><ellipse rx="22" ry="6" fill="#1a140d"/></g>
<g transform="translate(40,905)"><path d="M-40,-20 L160,-60 L170,-40 L-30,0Z" fill="#0d0d10"/><circle cx="160" cy="-50" r="12" fill="#18181c"/><circle cx="20" cy="-8" r="34" fill="#1d140d"/><circle cx="20" cy="-8" r="12" fill="#0d0907"/></g>
</g>`;

const DECK_FRONT = `<g>
<path d="M-260,1080 L-260,560 Q-120,520 40,600 Q110,660 90,1080Z" fill="#050403"/>
<path d="M-200,620 Q-60,600 60,660 M-220,700 Q-60,680 80,740 M-220,800 Q-60,780 90,840" stroke="#1b140e" stroke-width="10" fill="none"/>
<path d="M1500,-40 Q1760,260 2200,180" stroke="#050403" stroke-width="16" fill="none"/>
<path d="M1680,120 L1700,300" stroke="#050403" stroke-width="10"/>
<path d="M1600,1080 Q1800,980 2240,1010 L2240,1080Z" fill="#060504"/>
</g>`;

// ---------------- cena 2: cabine do capitão ----------------
function boards(x0, x1, y0, y1, w, cols) {
  let s = '';
  for (let x = x0, i = 0; x < x1; x += w, i++) {
    s += `<rect x="${x}" y="${y0}" width="${w - 4}" height="${y1 - y0}" fill="${cols[i % cols.length]}"/>`;
    s += `<path d="M${x + 6},${y0} L${x + 6},${y1}" stroke="#000" stroke-width="2" opacity="0.25"/>`;
    s += `<circle cx="${x + w / 2}" cy="${y0 + 90 + (i % 3) * 40}" r="3" fill="#000" opacity="0.35"/><circle cx="${x + w / 2}" cy="${y1 - 70}" r="3" fill="#000" opacity="0.35"/>`;
  }
  return s;
}
const CABIN_WALL = `<g>
<defs>
<radialGradient id="s2port"><stop offset="0" stop-color="#2b3e5e"/><stop offset="1" stop-color="#0a101c"/></radialGradient>
<radialGradient id="s2warm" cx="0.5" cy="0.35" r="0.7"><stop offset="0" stop-color="#ffb85c" stop-opacity="0.32"/><stop offset="1" stop-color="#ffb85c" stop-opacity="0"/></radialGradient>
</defs>
${boards(-300, 2240, -100, 1100, 92, ['#3a2618', '#33210f', '#3e2a1a', '#2f1f12'])}
<rect x="-300" y="-100" width="2540" height="1200" fill="url(#s2warm)"/>
<g transform="translate(1460,380)"><circle r="118" fill="#7a5a2a"/><circle r="104" fill="#3d2c14"/><circle r="92" fill="url(#s2port)"/>
<path d="M-92,30 Q-40,10 0,24 Q50,40 92,18 L92,92 L-92,92Z" fill="#0b1422"/>
<path d="M-70,-60 L-40,40 M-20,-80 L10,30 M30,-70 L60,40" stroke="#9fb3d4" stroke-width="2" opacity="0.4"/>
${Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `<circle cx="${f1(Math.cos(a) * 111)}" cy="${f1(Math.sin(a) * 111)}" r="5" fill="#c9a227"/>`; }).join('')}
<path d="M-60,-70 Q-20,-90 20,-80" stroke="#ffffff" stroke-width="5" opacity="0.18" fill="none"/></g>
<g transform="translate(470,330)"><rect x="-170" y="-120" width="340" height="240" fill="#5a3e22"/><rect x="-156" y="-106" width="312" height="212" fill="#d9c49a"/>
<path d="M-130,-60 Q-80,-90 -30,-50 Q20,-20 60,-60 Q100,-90 130,-50 M-120,40 Q-60,10 0,50 Q60,80 120,30" stroke="#8a6a3a" stroke-width="3" fill="none"/>
<path d="M-100,-20 L-80,-30 L-60,-10 L-70,10Z M40,0 L70,-10 L90,20 L60,30Z" fill="#a88a5a"/>
<path d="M-40,60 L-20,20 L0,60Z" fill="#6a4a2a"/><path d="M-20,20 L-20,-10" stroke="#6a4a2a" stroke-width="2"/>
<circle cx="100" cy="60" r="20" fill="none" stroke="#8a6a3a" stroke-width="2"/><path d="M100,40 L100,80 M80,60 L120,60" stroke="#8a6a3a" stroke-width="2"/>
<path d="M-60,-40 L-10,-10 L30,20 L80,40" stroke="#9a2a2a" stroke-width="3" stroke-dasharray="8 6" fill="none"/><path d="M74,34 L86,46 M86,34 L74,46" stroke="#9a2a2a" stroke-width="4"/></g>
<g transform="translate(980,250)"><rect x="-200" y="0" width="400" height="16" fill="#24170c"/><path d="M-180,16 L-160,50 L-150,16 M160,16 L170,50 L180,16" stroke="#24170c" stroke-width="8" fill="none"/>
<rect x="-170" y="-70" width="26" height="70" rx="6" fill="#2d5a3a"/><rect x="-162" y="-90" width="10" height="22" fill="#2d5a3a"/>
<rect x="-130" y="-56" width="30" height="56" rx="8" fill="#6a2a1a"/><rect x="-120" y="-70" width="10" height="16" fill="#6a2a1a"/>
<rect x="-80" y="-40" width="70" height="40" fill="#4a3018"/><rect x="-74" y="-34" width="58" height="6" fill="#8a6a3a"/>
<path d="M10,0 L10,-60 L24,-64 L24,0Z M28,0 L28,-52 L40,-54 L40,0Z M44,0 L44,-66 L58,-62 L58,0Z" fill="#5a2a2a"/>
<circle cx="130" cy="-34" r="34" fill="#7a5a2a"/><circle cx="130" cy="-34" r="28" fill="#2f4a5a"/><path d="M110,-50 Q130,-30 150,-48 M104,-28 Q130,-14 156,-26" stroke="#8aa070" stroke-width="4" fill="none"/><rect x="124" y="-2" width="12" height="4" fill="#5a3e22"/></g>
</g>`;

const CABIN_BEAMS = `<g>
<defs><radialGradient id="s2lamp"><stop offset="0" stop-color="#ffe0a0" stop-opacity="1"/><stop offset="0.25" stop-color="#ffb85c" stop-opacity="0.45"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient></defs>
<rect x="-300" y="-100" width="2540" height="150" fill="#1a0f08"/>
<rect x="-300" y="40" width="2540" height="14" fill="#2a1a0e"/>
${Array.from({ length: 7 }, (_, i) => `<path d="M${-200 + i * 380},-100 L${-170 + i * 380},54 L${-110 + i * 380},54 L${-140 + i * 380},-100Z" fill="#120a05"/>`).join('')}
<path d="M960,54 L960,250" stroke="#14100c" stroke-width="5" stroke-dasharray="10 5"/>
<circle cx="960" cy="320" r="330" fill="url(#s2lamp)"/>
<path d="M928,250 L992,250 L1000,268 L986,360 L934,360 L920,268Z" fill="#1d140c"/>
<rect x="936" y="270" width="48" height="84" fill="#ffd27a"/>
<path d="M960,270 L960,354 M936,312 L984,312" stroke="#1d140c" stroke-width="5"/>
<path d="M930,360 L990,360 L976,380 L944,380Z" fill="#1d140c"/>
<ellipse cx="960" cy="312" rx="12" ry="20" fill="#fff6d8"/>
</g>`;

const CABIN_FURNITURE = `<g>
<defs><radialGradient id="s2candle"><stop offset="0" stop-color="#fff2c0" stop-opacity="1"/><stop offset="0.3" stop-color="#ffb85c" stop-opacity="0.4"/><stop offset="1" stop-color="#ffb85c" stop-opacity="0"/></radialGradient></defs>
<g transform="translate(1340,770)"><rect x="-300" y="-16" width="600" height="28" rx="4" fill="#4a2e16"/><rect x="-300" y="-16" width="600" height="6" fill="#6a4426"/>
<rect x="-270" y="12" width="26" height="190" fill="#2e1c0c"/><rect x="244" y="12" width="26" height="190" fill="#2e1c0c"/><rect x="-250" y="40" width="500" height="14" fill="#241608"/>
<path d="M-220,-16 L-60,-24 L-40,-16Z" fill="#d9c49a"/><path d="M-200,-18 L-80,-22" stroke="#8a6a3a" stroke-width="2"/>
<path d="M-30,-16 L-26,-44 L-6,-44 L-2,-16Z" fill="#3a5a3a" opacity="0.9"/>
<g transform="translate(120,-16)"><circle cy="-60" r="120" fill="url(#s2candle)"/><rect x="-10" y="-50" width="20" height="50" fill="#efe3c6"/><ellipse cx="0" cy="-60" rx="6" ry="12" fill="#ffd27a"/><ellipse cx="0" cy="-57" rx="3" ry="6" fill="#fff"/><rect x="-20" y="-4" width="40" height="6" rx="3" fill="#8a6a3a"/></g>
<path d="M190,-16 L250,-16 L240,-30 L200,-30Z" fill="#6a5030"/><circle cx="220" cy="-36" r="10" fill="#c9a227"/></g>
<g transform="translate(1720,930)"><rect x="-50" y="-160" width="14" height="160" fill="#2a1808"/><rect x="-50" y="-170" width="90" height="16" fill="#3a2410"/><rect x="26" y="-90" width="14" height="90" fill="#2a1808"/><rect x="-50" y="-98" width="90" height="14" fill="#3a2410"/></g>
<g transform="translate(240,930)"><rect x="-150" y="-150" width="300" height="150" rx="6" fill="#3a2410"/><path d="M-150,-150 Q0,-210 150,-150Z" fill="#4a2e16"/><rect x="-150" y="-100" width="300" height="12" fill="#c9a227" opacity="0.6"/><rect x="-16" y="-120" width="32" height="40" rx="4" fill="#c9a227"/><path d="M-150,-150 L-150,0 M150,-150 L150,0" stroke="#1a1006" stroke-width="10"/></g>
</g>`;

const CABIN_FLOOR = `<g>
<path d="M-300,940 L2220,940 L2420,1300 L-500,1300Z" fill="#2e1d10"/>
${planks(940, 1300, 30, '#1a0f07')}
<ellipse cx="1000" cy="1010" rx="520" ry="60" fill="#ffb85c" opacity="0.12"/>
<path d="M-300,940 L2220,940" stroke="#1a0f07" stroke-width="6"/>
</g>`;

const CABIN_FRONT = `<g>
<rect x="-300" y="-100" width="390" height="1300" fill="#0a0603"/>
<rect x="60" y="-100" width="26" height="1300" fill="#1c120a"/>
<path d="M1880,-100 Q1960,200 1900,420 Q1870,520 1960,600" stroke="#0a0603" stroke-width="14" fill="none"/>
<path d="M1700,-100 L1760,-100 L2240,240 L2240,330Z" fill="#0a0603"/>
</g>`;

const W = (text, from, to) => {
  const w = text.split(' ');
  const step = (to - from) / w.length;
  return [{ start: from, end: to, words: w.map((t, i) => ({ t, s: Math.round(from + i * step), e: Math.round(from + (i + 1) * step) })) }];
};

export const STORY_THEME = {
  bg1: '#05070d', bg2: '#141b29', ink: '#f3efe6', accent: '#e9c46a', accent2: '#5b8def',
  font: '"Segoe UI", sans-serif', headFont: '"Segoe UI", sans-serif', uppercase: false, light: false, captionPos: 'bottom', captions: true,
  look: { silhouette: 'solid', outline: '#07080c', grade: 'cool', grain: true, letterbox: true, vignette: true, depthBlur: true, cameraEnergy: 0.55, avgShotSec: 3.5 },
};

export const STORY_SCENES = [
  {
    frames: 240,
    captions: W('Naquela noite, o mar quis engolir o Estrela do Sul inteiro.', 6, 230),
    story: {
      setting: {
        sky: ['#04060b', '#1b2538', '#0a0e16'], light: '#a9c1e6', lightX: 0.72, lightY: 0.16, ambient: 'rain', ground: 0.86, rock: 0.7,
        layers: [
          { depth: 0.03, svg: DECK_SKY },
          { depth: 0.18, svg: DECK_FARSEA },
          { depth: 0.36, svg: DECK_SWELL },
          { depth: 0.6, svg: DECK_SHIP },
          { depth: 0.75, svg: DECK_DECK },
          { depth: 0.96, svg: DECK_FRONT },
        ],
      },
      cast: [
        { ...SAILOR, x: 0.42, facing: 'right', action: 'run', speaking: false, scale: 0.95, enter: 'left', beats: [{ at: 0, action: 'idle' }, { at: 0.36, action: 'point' }, { at: 0.72, action: 'cower' }] },
        { ...CAPTAIN, x: 0.66, facing: 'left', action: 'talk', speaking: true, scale: 1.08 },
      ],
      shots: [
        { at: 0, type: 'establishing', move: 'push_in', focus: null },
        { at: 0.22, type: 'medium', move: 'handheld', focus: 0 },
        { at: 0.45, type: 'over_shoulder', move: 'static', focus: 1 },
        { at: 0.68, type: 'low_angle', move: 'push_in', focus: 1 },
        { at: 0.86, type: 'close', move: 'shake', focus: 0 },
      ],
      transitionIn: 'fade',
      fx: ['lightning'],
    },
  },
  {
    frames: 210,
    captions: W('Na cabine, o capitão abriu o mapa que ninguém deveria ver.', 6, 200),
    story: {
      setting: {
        sky: ['#140c06', '#24160c', '#100904'], light: '#ffb85c', lightX: 0.5, lightY: 0.3, ambient: 'dust', ground: 0.88, shafts: true,
        layers: [
          { depth: 0.2, svg: CABIN_WALL },
          { depth: 0.42, svg: CABIN_BEAMS },
          { depth: 0.62, svg: CABIN_FURNITURE },
          { depth: 0.75, svg: CABIN_FLOOR },
          { depth: 0.97, svg: CABIN_FRONT },
        ],
      },
      cast: [
        { ...SAILOR, x: 0.33, facing: 'right', action: 'idle', speaking: false, scale: 0.95, enter: 'left', beats: [{ at: 0, action: 'idle' }, { at: 0.8, action: 'cower' }] },
        { ...CAPTAIN, x: 0.6, facing: 'left', action: 'talk', speaking: true, scale: 1.08, beats: [{ at: 0, action: 'talk' }, { at: 0.55, action: 'point', facing: 'right' }] },
      ],
      shots: [
        { at: 0, type: 'wide', move: 'pan_right', focus: null },
        { at: 0.3, type: 'close', move: 'push_in', focus: 1 },
        { at: 0.55, type: 'over_shoulder', move: 'handheld', focus: 0 },
        { at: 0.78, type: 'extreme_close', move: 'dolly_zoom', focus: 1 },
      ],
      transitionIn: 'whip_left',
      fx: ['slowmo_dust'],
    },
  },
];

export const STORY_SAMPLE = { fps: 30, width: 1920, height: 1080, theme: STORY_THEME, scenes: STORY_SCENES };
