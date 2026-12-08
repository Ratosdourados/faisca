// Gera um conjunto de dados de DEMONSTRAÇÃO (fictícios) numa pasta isolada,
// para o supervisor comparar as telas com as do app original com conteúdo
// parecido. Nada aqui toca nos seus dados reais.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ff = (args, cwd) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd, windowsHide: true });
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr?.toString());
};
const FONT = "C\\:/Windows/Fonts/impact.ttf";

// "Thumbnail" sintética: fundo colorido + texto grande, estilo YouTube.
function fakeThumb(out, text, c0, c1, seed) {
  const dir = path.dirname(out);
  const tf = path.basename(out) + '.txt';
  fs.writeFileSync(path.join(dir, tf), text.toUpperCase(), 'utf8');
  ff(['-f', 'lavfi', '-i', `gradients=s=640x360:c0=${c0}:c1=${c1}:c2=0x111111:nb_colors=3:seed=${seed}:duration=1`, '-vf',
    `drawtext=fontfile='${FONT}':textfile='${tf}':fontsize=64:fontcolor=white:borderw=6:bordercolor=black:x=28:y=h-text_h-30:line_spacing=4,drawbox=x=420:y=40:w=170:h=170:color=0xFFFFFF@0.18:t=fill`,
    '-frames:v', '1', '-q:v', '4', path.basename(out)], dir);
  fs.rmSync(path.join(dir, tf), { force: true });
}
function avatar(out, c) {
  ff(['-f', 'lavfi', '-i', `gradients=s=96x96:c0=${c}:c1=0x222222:seed=5:duration=1`, '-frames:v', '1', '-q:v', '4', path.basename(out)], path.dirname(out));
}

const COLORS = [['0xE76F51', '0x264653'], ['0x2A9D8F', '0xE9C46A'], ['0x8338EC', '0x3A86FF'], ['0xFF006E', '0xFB5607'], ['0x06D6A0', '0x118AB2'], ['0xFFBE0B', '0x8D0801'], ['0x4361EE', '0x7209B7'], ['0x9B5DE5', '0xF15BB5'], ['0x00BBF9', '0x00F5D4'], ['0xEF476F', '0x073B4C'], ['0x588157', '0x344E41'], ['0xBC6C25', '0x283618']];

export function seedDemo(dataDir) {
  fs.rmSync(dataDir, { recursive: true, force: true });
  const up = path.join(dataDir, 'uploads', 'demo');
  const pj = path.join(dataDir, 'projects');
  fs.mkdirSync(up, { recursive: true });
  fs.mkdirSync(pj, { recursive: true });
  const now = Date.now();
  const iso = (d) => new Date(now + d * 86400000).toISOString();
  let n = 0;
  const id = () => 'demo' + String(++n).padStart(4, '0');

  const moldes = [
    ['🐱', 'Mundo Felino', 'curiosidades sobre gatos'], ['🖼️', 'Arte Escondida', 'segredos de pinturas famosas'], ['🐠', 'Aquário Simples', 'aquarismo para iniciantes'],
    ['✈️', 'Rotas do Brasil', 'viagens baratas pelo Brasil'], ['🌆', 'Cidades Incríveis', 'cidades do mundo'], ['🏴‍☠️', 'Lendas do Mar', 'histórias de piratas'], ['🌙', 'Contos de Ninar', 'histórias para dormir'],
  ].map(([icon, name, niche], i) => {
    const vertical = i === 2 || i === 4;
    return { id: id(), icon, name, niche, channelName: name, styleId: ['anim-doc', 'documentario', 'anim-explica', 'aurora', 'anim-neon', 'anim-misterio', 'popup'][i], kind: vertical ? 'vertical' : 'long', format: vertical ? '9:16' : '16:9', platforms: vertical ? ['shorts', 'instagram', 'tiktok'] : ['youtube'], durationMin: vertical ? 1 : 8, language: i === 5 ? 'inglês (EUA)' : 'português do Brasil', languageCode: i === 5 ? 'en' : 'pt-BR', characters: i === 5 ? [{ name: 'Capitã Mara', about: 'pirata temida, justa com a tripulação' }, { name: 'Tico', about: 'grumete curioso' }] : [], baseContext: i === 5 ? 'Caribe, 1715. Um navio pirata foge da marinha espanhola.' : '', channelIds: [], profileIds: [], postTimes: '12:00, 18:00', privacy: 'public', autoUpload: false, cover: null, createdAt: iso(-30) };
  });
  const profiles = [{ id: id(), platform: 'instagram', name: 'Aquário Simples', handle: '@aquariosimples', createdAt: iso(-20) }, { id: id(), platform: 'tiktok', name: 'Cidades', handle: '@cidadesincriveis', createdAt: iso(-20) }];
  moldes[2].profileIds = [profiles[0].id];
  moldes[4].profileIds = [profiles[1].id];

  const titles = [
    ['Como um gato escolhe o dono favorito', 'Ciência Pet', 824.4, 8400, 2100000, 954], ['Por que seu gato te segue até o banheiro', 'Bichos & Cia', 230.2, 4300, 368000, 426],
    ['O quadro que esconde um segredo há 600 anos', 'Arte Explicada', 184.7, 4200, 1100000, 3816], ['A cidade que ninguém consegue visitar', 'Mapas Curiosos', 129.1, 122000, 334000, 1121],
    ['Zerei o jogo no modo mais difícil possível', 'PixelZero', 100.1, 266000, 4200000, 1512], ['6 sinais de amor que seu cachorro dá', 'Vida de Cão', 60.5, 35000, 1700000, 900],
    ['O dia em que tudo deu errado no oceano', 'Mar Profundo', 49.0, 3700, 2500000, 2082], ['22 milhões de jogadores e um erro fatal', 'GameLab', 41.6, 17000, 1200000, 420],
    ['O aquário de 20 litros perfeito', 'Peixe Fácil', 33.2, 9100, 410000, 760], ['A ilha onde só moram gatos', 'Mundo Animal', 28.4, 51000, 980000, 640],
    ['O pirata mais temido da história', 'Contos do Mar', 22.9, 88000, 1300000, 1380], ['Gramado gastando pouco dinheiro', 'Viaje Barato', 18.1, 140000, 760000, 840],
  ];
  const results = titles.map(([title, ch, outlier, subs, views, secs], i) => {
    const vid = 'demovid' + i;
    fakeThumb(path.join(up, `${vid}.jpg`), title.split(' ').slice(0, 3).join(' '), ...COLORS[i % COLORS.length], i + 1);
    return { videoId: vid, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(title)}`, title, description: '', thumbnail: `/files/demo/${vid}.jpg`, channelId: 'UCdemo' + i, channelTitle: ch, publishedAt: iso(-(10 + i * 9)), durationSec: secs, views, likes: 0, comments: 0, subs, channelAvgViews: Math.round(views / outlier), outlier, viewsPerSub: views / subs, viewsPerDay: Math.round(views / (10 + i * 9)), ageDays: 10 + i * 9 };
  });
  const myLinks = results.map((r, i) => ({ id: id(), addedAt: iso(-i), ...r }));

  const chDefs = [['Mundo Felino', 87122, '0xE76F51', 26000], ['Arte Escondida', 14123, '0x8338EC', 11000], ['Aquário Simples', 6320, '0x2A9D8F', 5200], ['Rotas do Brasil', 31487, '0x3A86FF', 9000], ['Cidades Incríveis', 9874, '0x7209B7', 4100], ['Lendas do Mar', 3912, '0xBC6C25', 2300], ['Contos de Ninar', 18250, '0x264653', 6400]];
  const rnd = (k) => ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const channels = chDefs.map(([title, subs, c, avg], i) => {
    const cid = id();
    avatar(path.join(up, `av${i}.jpg`), c);
    const daily = [];
    const spike = 8 + i * 2; // dia (contando de hoje para trás) em que um vídeo estourou
    for (let d = 729; d >= 0; d--) {
      const day = new Date(now - d * 86400000).toISOString().slice(0, 10);
      const boost = d <= spike && d > spike - 14 ? 1 + 1.6 * Math.exp(-(spike - d) / 4) : 1;
      const v = Math.round(avg * (0.85 + 0.3 * rnd(d * 7 + i)) * boost * (d < 60 ? 1.25 : 1));
      daily.push({ day, views: v, minutes: Math.round(v * 6.5), subs: Math.round(v / 330), revenue: +(v * 0.0062).toFixed(2) });
    }
    moldes[i].channelIds = [cid];
    moldes[i].productName = ['Ebook de cuidados com gatos', 'Ebook: 30 pinturas e seus segredos', 'Guia do aquário fácil', 'Roteiros baratos pelo Brasil', 'Guia de cidades', 'Livro de lendas', 'Histórias para dormir'][i];
    return { id: cid, channelId: 'UCdemoch' + i, title, thumbnail: `/files/demo/av${i}.jpg`, createdAt: iso(-60), stats: { subscribers: subs, totalViews: subs * 120, videoCount: 140 - i * 30, daily, hasRevenue: true, fetchedAt: iso(0) } };
  });
  const demoSales = [];
  for (let k = 0; k < 600; k++) {
    const i = k % 7;
    demoSales.push({ id: 's' + k, date: new Date(now - ((k * 7919) % 365) * 86400000).toISOString().slice(0, 10), productId: null, productName: moldes[i].productName, amount: [24.9, 19.9, 29.9, 27, 17, 14.9, 19.9][i] });
  }
  const ledger = [
    { id: id(), channelId: channels[0].id, type: 'parceria', amount: 586.9, note: 'publi ração premium', date: iso(-3).slice(0, 10) },
    { id: id(), channelId: channels[1].id, type: 'fora', amount: 120, note: 'venda pelo direct', date: iso(-5).slice(0, 10) },
  ];

  const projects = [];
  const proj = (o) => projects.push({ id: id(), createdAt: iso(-1), log: [], makeThumb: true, styleId: null, resolution: null, ...o });
  proj({ topic: results[0].title, title: results[0].title, reference: results[0], moldeId: moldes[0].id, status: 'rascunho', stageProgress: 0 });
  proj({ topic: results[2].title, title: results[2].title, reference: results[2], moldeId: moldes[1].id, status: 'edição', stageProgress: 64 });
  proj({ topic: results[5].title, title: results[5].title, reference: results[5], moldeId: moldes[0].id, status: 'narração', stageProgress: 30 });
  proj({ topic: results[6].title, title: results[6].title, reference: results[6], moldeId: moldes[5].id, status: 'na fila', stageProgress: 0 });
  proj({ topic: results[4].title, title: results[4].title, reference: results[4], moldeId: null, status: 'rascunho', stageProgress: 0 });
  proj({ topic: results[7].title, title: results[7].title, reference: results[7], moldeId: null, status: 'rascunho', stageProgress: 0 });
  const ready = [
    ['Ele te escolheu', '21 sinais raros de que o seu gato escolheu você', 0], ['Como ele fez isso?', 'Como o pintor fez isso há 355 anos?', 1], ['Gramado com pouco dinheiro', 'Gramado com pouco dinheiro: roteiro de 3 dias', 3],
    ['Aquário pequeno', '7 peixes que vivem bem em aquário pequeno', 2], ['O pirata mais temido', 'O pirata mais temido da história', 5], ['Uma noite no castelo', 'Uma noite inteira num castelo medieval', 6],
  ];
  ready.forEach(([thumbText, title, mi], k) => {
    const pid = id();
    const dir = path.join(pj, pid);
    fs.mkdirSync(dir, { recursive: true });
    fakeThumb(path.join(dir, 'thumbnail.jpg'), thumbText, ...COLORS[(k + 3) % COLORS.length], k + 20);
    const slot = new Date(now + (k + 1) * 86400000);
    slot.setHours(k % 2 ? 18 : 12, 0, 0, 0);
    projects.push({ id: pid, createdAt: iso(-1), log: [], topic: title, title, moldeId: moldes[mi].id, status: 'pronto', stageProgress: 100, inUploadQueue: true, scheduledFor: slot.toISOString(), durationSec: 600 + k * 77, thumb: `/media/${pid}/thumbnail.jpg`, video: `/media/${pid}/video.mp4`, renderedAt: 1, pkg: { title, altTitles: [], description: 'Descrição de demonstração.', tags: ['demo'], thumbnailText: thumbText, scenes: [] } });
  });
  [['A ilha dos gatos', 'A ilha onde só moram gatos', 0, 2], ['Quadro proibido', 'O quadro que ninguém pode ver', 1, 3], ['Peixe raro', 'O peixe mais raro do Brasil', 2, -1]].forEach(([tt, title, mi, d], k) => {
    const pid = id();
    const dir = path.join(pj, pid);
    fs.mkdirSync(dir, { recursive: true });
    fakeThumb(path.join(dir, 'thumbnail.jpg'), tt, ...COLORS[(k + 7) % COLORS.length], k + 40);
    projects.push({ id: pid, createdAt: iso(-2), log: [], topic: title, title, moldeId: moldes[mi].id, status: d > 0 ? 'agendado' : 'publicado', durationSec: 700, thumb: `/media/${pid}/thumbnail.jpg`, renderedAt: 1, upload: { videoId: 'x', url: 'https://youtu.be/', channelId: channels[mi].id, channelTitle: channels[mi].title, at: iso(-1), publishAt: d > 0 ? iso(d) : null } });
  });

  // Personagens e cenários de exemplo (desenho simples, no esqueleto do motor).
  const part = { head: '<circle cx="0" cy="-42" r="34"/><path d="M-40 -60 L40 -60 L26 -84 L-20 -88 Z"/>', torso: '<path d="M-30 0 L30 0 L36 140 L-36 140 Z"/>', armL: '<rect x="-8" y="0" width="16" height="116" rx="8"/>', armR: '<rect x="-8" y="0" width="16" height="116" rx="8"/>', legL: '<rect x="-10" y="0" width="20" height="148" rx="9"/><ellipse cx="10" cy="146" rx="20" ry="7"/>', legR: '<rect x="-10" y="0" width="20" height="148" rx="9"/><ellipse cx="10" cy="146" rx="20" ry="7"/>' };
  const characters = [
    { id: id(), createdAt: iso(-1), name: 'Capitão Ravel', about: 'capitão desconfiado e teimoso', appearance: 'chapéu de capitão, casaco longo', voice: '', voiceRate: 0, main: true, drawing: { color: '#2b2f3a', parts: part } },
    { id: id(), createdAt: iso(-1), name: 'Lia', about: 'grumete curiosa e corajosa', appearance: 'baixa, lenço na cabeça', voice: '', voiceRate: 0, main: true, drawing: { color: '#5b3a5e', parts: { ...part, head: '<circle cx="0" cy="-40" r="30"/><path d="M-30 -52 Q0 -86 30 -52 L34 -40 L-34 -40 Z"/>' } } },
  ];
  const cenarios = [{ id: id(), createdAt: iso(-1), name: 'Convés na tempestade', about: 'navio à noite, chuva', drawing: { sky: ['#0d1b2a', '#415a77'], light: '#e0e1dd', ambient: 'rain', groundY: 900, layers: [{ depth: 0.1, svg: '<g><circle cx="1500" cy="200" r="70" fill="#e0e1dd" opacity=".8"/><path d="M-200 700 Q400 600 900 700 T2120 680 L2120 1080 L-200 1080 Z" fill="#1b263b"/></g>' }, { depth: 0.6, svg: '<g fill="#0b1320"><rect x="300" y="150" width="24" height="760"/><path d="M324 180 L700 300 L324 620 Z" opacity=".85"/><rect x="1300" y="220" width="20" height="690"/></g>' }, { depth: 0.9, svg: '<g fill="#05080f"><rect x="-200" y="900" width="2320" height="180"/><rect x="-200" y="860" width="2320" height="24"/></g>' }] } }];
  moldes[5].castIds = characters.map((c) => c.id);
  moldes[5].cenarioIds = cenarios.map((c) => c.id);
  myLinks.slice(0, 3).forEach((r, i) => { r.channelId = channels[i % channels.length].id; r.url = r.url || `https://www.youtube.com/watch?v=${r.videoId}`; });
  if (myLinks[0]) myLinks[0].analysis = { summary: 'Lenda de piratas narrada com silhuetas e câmera lenta.', language: 'en', characters: [{ name: 'Old Captain', role: 'protagonista', appearance: 'chapéu, barba', personality: 'rabugento', isMain: true }], settings: [{ name: 'Ship deck', description: 'convés à noite' }], script: { hook: 'pergunta no 1º segundo', structure: '3 atos', narration: 'narrador', sentenceStyle: 'curtas', beats: ['gancho', 'virada', 'final'] }, camera: { shotTypes: ['wide', 'close'], moves: ['push_in'], transitions: ['cut'], notes: 'cortes a cada 3 s' }, animation: { technique: 'silhueta 2D', characterLook: 'pretos', motionNotes: 'fluido', detailNotes: 'camadas' }, look: {}, palette: {}, captions: {} };
  if (myLinks[0]) myLinks[0].rhythm = { analyzedSec: 300, cuts: 80, cutsPerMinute: 16, avgShotSec: 3.6, shortestShotSec: 0.5, longestShotSec: 9 };
  { // um vídeo esperando aprovação
    const pid = id();
    const dir = path.join(pj, pid);
    fs.mkdirSync(dir, { recursive: true });
    fakeThumb(path.join(dir, 'thumbnail.jpg'), 'A tempestade', ...COLORS[1], 77);
    projects.unshift({ id: pid, createdAt: iso(0), log: [], topic: 'A tempestade do capitão', title: 'A noite em que o capitão desistiu do navio', moldeId: moldes[5].id, status: 'revisão', stageProgress: 100, durationSec: 58, thumb: `/media/${pid}/thumbnail.jpg`, video: `/media/${pid}/video.mp4`, renderedAt: 1, pkg: { title: 'A noite em que o capitão desistiu do navio', scenes: [] } });
  }

  const db = {
    characters, cenarios, stylesReset: true,
    config: { anthropicKey: 'demo',model: 'claude-opus-5-5', youtubeApiKey: 'demo', googleClientId: 'demo', googleClientSecret: 'demo', pexelsKey: '', elevenlabsKey: '', openaiKey: '', kiwifyClientId: '', kiwifyClientSecret: '', kiwifyAccountId: '', dailyUploadLimit: '6' },
    moldes, customStyles: [], savedIdeas: [{ id: id(), title: results[9].title, videoId: results[9].videoId, reference: results[9], niche: 'gatos', angle: '', createdAt: iso(-1) }],
    myLinks, profiles, projects, channels, snapshots: [], ledger,
    uploadsLog: [{ at: new Date(now - 3600000).toISOString() }, { at: new Date(now - 7200000).toISOString() }],
    demoSales,
  };
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify(db, null, 1));
  return db;
}
