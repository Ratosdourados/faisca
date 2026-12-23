// faísca — interface
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d = 0) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d });
const compact = (n) => {
  if (n == null || Number.isNaN(+n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return nf(n / 1e9, 1) + ' bi';
  if (a >= 1e6) return nf(n / 1e6, 1) + ' mi';
  if (a >= 1e3) return nf(n / 1e3, a >= 1e4 ? 0 : 1) + ' mil';
  return nf(n);
};
const brl = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const dur = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const ss = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };
const ago = (iso) => {
  const d = (Date.now() - new Date(iso)) / 86400000;
  if (d < 1) return 'hoje';
  if (d < 2) return 'há 1 dia';
  if (d < 7) return `há ${Math.floor(d)} dias`;
  if (d < 14) return 'há 1 semana';
  if (d < 30) return `há ${Math.floor(d / 7)} semanas`;
  if (d < 60) return 'há 1 mês';
  if (d < 365) return `há ${Math.floor(d / 30)} meses`;
  return d < 730 ? 'há 1 ano' : `há ${Math.floor(d / 365)} anos`;
};
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const slotText = (iso) => {
  const d = new Date(iso);
  return { day: `${WD[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, hour: d.getMinutes() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` : `${d.getHours()}h` };
};
const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const addDays = (s, n) => ymd(new Date(new Date(s + 'T12:00:00').getTime() + n * 86400000));
const ICON = {
  play: '<svg viewBox="0 0 10 12"><path d="M0 0l10 6-10 6z" fill="currentColor"/></svg>',
  link: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  land: '<svg width="14" height="10" viewBox="0 0 14 10"><rect x=".75" y=".75" width="12.5" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  port: '<svg width="10" height="14" viewBox="0 0 10 14"><rect x=".75" y=".75" width="8.5" height="12.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
};

async function api(url, opts = {}) {
  const init = { ...opts };
  if (opts.body && !(opts.body instanceof Blob)) {
    init.body = JSON.stringify(opts.body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  const r = await fetch(url, init);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.blob();
  if (!r.ok) throw new Error(data?.error || `Erro ${r.status}`);
  return data;
}
function toast(msg, err = false) {
  const d = document.createElement('div');
  d.textContent = msg;
  if (err) d.className = 'e';
  $('#toast').append(d);
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, err ? 7000 : 3200);
}

// ---------- movimento ----------
// Entrada em cascata dos cards. Só roda quando você troca de aba (não nas atualizações automáticas).
const enterTimers = new WeakMap();
function animateIn(root) {
  if (!root) return;
  const items = $$('.vgrid > *, .qgrid > *, .tiles > *, .fgrid > *, .accbar > *, .dgrid > *, .sgrid > *, .prow, .rise, .cfg h3, .cfg .grid2', root);
  items.forEach((el, i) => el.style.setProperty('--i', Math.min(i, 16)));
  root.classList.remove('enter');
  void root.offsetWidth;
  root.classList.add('enter');
  clearTimeout(enterTimers.get(root));
  enterTimers.set(root, setTimeout(() => root.classList.remove('enter'), 1400));
}
// Pílula que desliza até a opção ativa (menu do topo e seletores).
const GL = {};
function glide(c, key) {
  if (!c) return;
  let g = c.querySelector(':scope > .glider');
  const on = c.querySelector(':scope > .on');
  if (!g) {
    g = document.createElement('span');
    g.className = 'glider';
    c.prepend(g);
    // primeira vez: aparece direto na opção ativa; depois: desliza a partir de onde estava
    const p = GL[key] || (on && { x: on.offsetLeft, w: on.offsetWidth });
    if (p) { g.style.transition = 'none'; g.style.transform = `translateX(${p.x}px)`; g.style.width = p.w + 'px'; void g.offsetWidth; g.style.transition = ''; }
  }
  if (!on || !on.offsetWidth) { g.style.opacity = 0; return; }
  const x = on.offsetLeft, w = on.offsetWidth;
  g.style.opacity = 1;
  g.style.transform = `translateX(${x}px)`;
  g.style.width = w + 'px';
  GL[key] = { x, w };
}
function glideAll(root = document) { $$('.seg[data-g]', root).forEach((s) => glide(s, s.dataset.g)); }
addEventListener('resize', () => { glide($('#tabs'), 'nav'); glideAll(); });
document.fonts?.ready.then(() => { glide($('#tabs'), 'nav'); glideAll(); });
async function busy(btn, fn) {
  const old = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${old}`; }
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}
function pickFile(accept) {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.onchange = () => resolve(i.files[0] || null);
    i.click();
  });
}

// ---------- popover e modal ----------
let openPop = null;
function closePop() {
  const p = openPop;
  openPop = null;
  if (!p) return;
  p.classList.add('out');
  setTimeout(() => p.remove(), 170);
}
function popover(anchor, html, { wide = false, align = 'left' } = {}) {
  closePop();
  const p = document.createElement('div');
  p.className = 'pop' + (wide ? ' wide' : '');
  p.innerHTML = html;
  document.body.append(p);
  const r = anchor.getBoundingClientRect();
  const w = p.offsetWidth;
  let left = align === 'right' ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  let top = r.bottom + 6 + scrollY;
  if (r.bottom + p.offsetHeight + 12 > innerHeight && r.top > p.offsetHeight) { top = r.top - p.offsetHeight - 6 + scrollY; p.classList.add('up'); }
  p.style.transformOrigin = `${align === 'right' ? 'right' : 'left'} ${p.classList.contains('up') ? 'bottom' : 'top'}`;
  p.style.left = left + 'px';
  p.style.top = top + 'px';
  openPop = p;
  return p;
}
document.addEventListener('mousedown', (e) => { if (openPop && !openPop.contains(e.target) && !e.target.closest('[data-pop]')) closePop(); });
addEventListener('scroll', () => { if (openPop && !openPop.matches(':hover')) closePop(); }, { passive: true });

function modal(title, body, foot = '', { wide = false } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><header>${title}<div class="sp"></div><button class="btn icon ghost" data-close>✕</button></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`;
  document.body.append(bg);
  const close = () => { if (bg.classList.contains('out')) return; bg.classList.add('out'); setTimeout(() => bg.remove(), 230); };
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
  bg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  bg._close = close;
  return { el: bg, close };
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || openPop) return;
  const top = [...document.querySelectorAll('.modal-bg:not(.out)')].pop();
  if (top?._close) top._close();
});

// ---------- estado ----------
const S = {
  view: 'formatos',
  status: {},
  moldes: [], styles: [], voices: [], channels: [], projects: [], profiles: [], platforms: {}, characters: [], cenarios: [], social: null,
  sort: 'added', myLinks: [], fmtFilter: 'all',
  upTab: 'producao', showOut: false,
  dash: null, period: { preset: 28 }, cardPeriod: {}, cardMetric: {},
};
const moldeOf = (id) => S.moldes.find((m) => m.id === id);
const styleOf = (id) => S.styles.find((s) => s.id === id);
const channelOf = (id) => S.channels.find((c) => c.id === id);
const PROD = ['revisão', 'rascunho', 'na fila', 'roteiro', 'imagens', 'narração', 'edição', 'thumbnail', 'erro'];
const ACTIVE = ['roteiro', 'imagens', 'narração', 'edição', 'thumbnail', 'enviando'];

// ---------- navegação ----------
function go(v) {
  if (v === 'moldes' || v === 'ideias') v = 'formatos'; // abas antigas
  const same = S.view === v && $('#v-' + v).classList.contains('on');
  S.view = v;
  $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  glide($('#tabs'), 'nav');
  $$('.view').forEach((s) => s.classList.toggle('on', s.id === 'v-' + v));
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
  closePop();
  window.scrollTo({ top: 0, behavior: same ? 'smooth' : 'instant' });
  const r = render[v]?.();
  if (r?.then) r.then(() => animateIn($('#v-' + v))); else animateIn($('#v-' + v));
  if (v === 'painel') loadDash();
}
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.v); });
document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); } });
addEventListener('hashchange', () => { const h = location.hash.slice(1).replace(/^(moldes|ideias)$/, 'formatos'); if (h && h !== S.view && $('#v-' + h)) go(h); });

// tema
const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
const MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
function applyThemeKnob() { $('#themeIcon').innerHTML = document.documentElement.dataset.theme === 'light' ? MOON : SUN; }
$('#themeBtn').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  const root = document.documentElement;
  root.classList.add('theming');
  clearTimeout(root._tt);
  root._tt = setTimeout(() => root.classList.remove('theming'), 420);
  root.dataset.theme = t;
  localStorage.setItem('faisca-theme', t);
  applyThemeKnob();
  if (S.view === 'painel') render.painel();
  if (S.view === 'config') renderAppearance();
});
applyThemeKnob();

// ---------- carregamento ----------
const load = {
  status: async () => { S.status = await api('/api/status'); renderBanners(); },
  moldes: async () => { S.moldes = await api('/api/moldes'); },
  styles: async () => { S.styles = await api('/api/styles'); },
  voices: async () => { S.voices = await api('/api/voices').catch(() => []); },
  channels: async () => { S.channels = await api('/api/channels'); },
  projects: async () => { S.projects = await api('/api/projects'); updateTabCount(); },
  myLinks: async () => { S.myLinks = await api('/api/refs'); },
  characters: async () => { S.characters = await api('/api/characters'); },
  cenarios: async () => { S.cenarios = await api('/api/cenarios'); },
  social: async () => { S.social = await api('/api/social/status').catch(() => null); },
  profiles: async () => { S.profiles = await api('/api/profiles'); },
  platforms: async () => { S.platforms = await api('/api/platforms'); },
};
function updateTabCount() {
  const n = S.projects.filter((p) => ACTIVE.includes(p.status) || p.status === 'na fila').length;
  $('#tabCount').textContent = n ? `· ${n}` : '';
}
function renderBanners() {
  const s = S.status;
  const miss = [];
  if (!s.ffmpeg) miss.push('<b>ffmpeg</b>');
  if (!s.anthropic) miss.push(s.claudeCode?.installed ? '<b>IA</b> (login do Claude Code ou chave da API)' : '<b>Anthropic</b> (roteiros)');
  if (!s.youtube) miss.push('<b>YouTube Data API</b> (números dos links)');
  if (!s.oauth) miss.push('<b>OAuth do Google</b> (upload e painel)');
  let html = '';
  if (s.update) html += `<div class="banner update">Nova versão <b>${esc(s.update.version)}</b> disponível. ${esc(s.update.notes)} ${s.update.url ? `<a class="btn xs pri" href="${esc(s.update.url)}" target="_blank">Atualizar</a>` : ''}</div>`;
  if (miss.length) html += `<div class="banner">Falta configurar: ${miss.join(' · ')}<div class="sp"></div><button class="btn xs" data-go="config">Configurar</button></div>`;
  $('#banners').innerHTML = html;
}

const render = {};

// =====================================================================
// TAREFAS DEMORADAS (análise de links, desenhos, prévias)
// =====================================================================
const TASKS = new Map();
function drawTasks() {
  let box = $('#tasks');
  if (!box) { box = document.createElement('div'); box.id = 'tasks'; document.body.append(box); }
  const list = [...TASKS.values()];
  box.innerHTML = list.map((t) => `<div class="task ${t.status}"><b>${esc(t.label)}</b><small>${esc(t.status === 'erro' ? t.error : t.status === 'ok' ? 'Pronto' : t.step || 'Começando…')}</small>${t.status === 'rodando' ? '<i class="spin"></i>' : '<button class="btn xs ghost" data-tclose="' + t.id + '">✕</button>'}</div>`).join('');
  box.onclick = (e) => { const c = e.target.closest('[data-tclose]'); if (c) { TASKS.delete(c.dataset.tclose); drawTasks(); } };
}
function watchTask(t, onDone) {
  if (!t?.id) return;
  TASKS.set(t.id, t);
  drawTasks();
  const tick = async () => {
    let cur;
    try { cur = await api('/api/tasks/' + t.id); } catch (e) { cur = { ...t, status: 'erro', error: e.message }; }
    TASKS.set(t.id, cur);
    drawTasks();
    if (cur.status === 'rodando') return setTimeout(tick, 1500);
    if (cur.status === 'ok') { setTimeout(() => { TASKS.delete(t.id); drawTasks(); }, 4000); await onDone?.(cur.result); }
    else toast(cur.error || 'Falhou.', true);
  };
  setTimeout(tick, 1200);
}

// Desenhos da IA (SVG) — limpos antes de entrar na página.
const cleanSvg = (s) => String(s || '').replace(/<\/?(script|foreignObject|iframe|image|a|use|style)\b[^>]*>/gi, '').replace(/\s(on\w+|href|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
function charSvg(c, cls = '') {
  const d = c?.drawing;
  const col = d?.color || c?.color || '#8a8f98';
  const P = d?.parts || {};
  const part = (k, x, y, r, fb) => `<g transform="translate(${x} ${y}) rotate(${r})">${cleanSvg(P[k]) || fb}</g>`;
  const arm = '<rect x="-9" y="0" width="18" height="118" rx="9"/>';
  const leg = '<rect x="-11" y="0" width="22" height="150" rx="10"/><ellipse cx="10" cy="146" rx="20" ry="8"/>';
  return `<svg class="charsvg ${cls}" viewBox="-30 -20 260 440" style="fill:${esc(col)}">${!d ? '<g opacity=".35">' : '<g>'}
    ${part('armL', 78, 128, 12, arm)}${part('legL', 88, 250, 5, leg)}${part('torso', 100, 110, 0, '<rect x="-30" y="0" width="60" height="145" rx="22"/>')}${part('legR', 112, 250, -5, leg)}${part('head', 100, 110, 0, '<circle cx="0" cy="-42" r="36"/>')}${part('armR', 122, 128, -14, arm)}</g></svg>`;
}
let svgSeq = 0;
function cenSvg(s, cls = '') {
  const d = s?.drawing;
  const sky = d?.sky?.length ? d.sky : ['#1b2a44', '#0b1220'];
  const id = 'sk' + ++svgSeq;
  return `<svg class="censvg ${cls}" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(sky[0])}"/><stop offset="1" stop-color="${esc(sky[1] || sky[0])}"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#${id})"/>${(d?.layers || []).map((l) => `<g>${cleanSvg(l.svg)}</g>`).join('')}${d ? '' : '<text x="960" y="560" text-anchor="middle" font-size="64" fill="#ffffff55" font-family="Segoe UI">desenhando…</text>'}</svg>`;
}
const charOf = (id) => S.characters.find((c) => c.id === id);
const cenOf = (id) => S.cenarios.find((c) => c.id === id);
const pickChips = (list, sel, kind, label) => `<div class="pickrow">${list.map((x) => `<button type="button" class="pk ${sel.has(x.id) ? 'on' : ''}" data-pick="${kind}" data-id="${x.id}">${kind === 'cast' ? charSvg(x, 'mini') : cenSvg(x, 'mini')}<span>${esc(x.name)}</span></button>`).join('')}<button type="button" class="pk add" data-new="${kind}">+ ${label}</button></div>`;

// =====================================================================
// FORMATOS (com os vídeos de referência de cada canal)
// =====================================================================
const EMOJIS = ['🎬', '🐱', '🐶', '🖼️', '🐠', '✈️', '🌆', '🏴‍☠️', '🌙', '💰', '📈', '🧠', '👻', '🚀', '⚽', '🎮', '🍳', '📚', '🏛️', '🌊', '🔬', '🎵', '💪', '🧘'];
const LANGS = [['português do Brasil', 'pt-BR', 'Português'], ['inglês (EUA)', 'en', 'Inglês'], ['português de Portugal', 'pt-PT', 'Português (Portugal)'], ['espanhol', 'es', 'Espanhol'], ['francês', 'fr', 'Francês'], ['alemão', 'de', 'Alemão'], ['italiano', 'it', 'Italiano'], ['japonês', 'ja', 'Japonês'], ['coreano', 'ko', 'Coreano'], ['hindi', 'hi', 'Hindi']];
const CATS = [['22', 'Pessoas e blogs'], ['27', 'Educação'], ['24', 'Entretenimento'], ['28', 'Ciência e tecnologia'], ['25', 'Notícias e política'], ['26', 'Guias e estilo'], ['19', 'Viagens e eventos'], ['15', 'Animais'], ['20', 'Jogos'], ['10', 'Música'], ['17', 'Esportes'], ['1', 'Filmes e animação']];
const PLAT_IC = { youtube: 'YT', shorts: 'S', instagram: 'IG', facebook: 'FB', tiktok: 'TT' };
const platName = (k) => S.platforms[k]?.label || k;
const platInfo = (k) => {
  const p = S.platforms[k];
  if (!p) return '';
  const lim = p.maxSec >= 1800 ? 'até 30 min' : p.maxSec >= 60 ? `até ${p.maxSec / 60} min` : `até ${p.maxSec} s`;
  return `${p.w}×${p.h} · ${lim}`;
};
const profileOf = (id) => S.profiles.find((p) => p.id === id);
const accountOf = (key) => (key.startsWith('ch:') ? channelOf(key.slice(3)) : profileOf(key.slice(3)));
const usesAccount = (m, key) => (key.startsWith('ch:') ? m.channelIds?.includes(key.slice(3)) : m.profileIds?.includes(key.slice(3)));
const durLabel = (min) => (min < 1 ? `${Math.round(min * 60)} s` : `${min} min`);
function coverBg(m) {
  const c = styleOf(m.styleId)?.bgColors || ['#1b2a44', '#0b1220'];
  return `linear-gradient(135deg, ${c[0]}, ${c[1] || c[0]})`;
}
const coverHtml = (m) => { const pv = !m.cover && (m.preview ? `/api/moldes/${m.id}/still` : styleOf(m.styleId)?.preview); return `<span class="cv" style="background:${coverBg(m)}">${m.cover || pv ? `<img src="${esc(m.cover || pv + '.jpg')}" loading="lazy" alt="" onerror="this.remove()">` : `<span class="ic">${esc(m.icon || '🎬')}</span>`}</span>`; };
const refreshFormatos = () => { if (S.view === 'formatos') render.formatos(); if (S.view === 'personagens') render.personagens(); };
const LINK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>';

render.formatos = () => {
  if (S.fmtFilter !== 'all' && !accountOf(S.fmtFilter)) S.fmtFilter = 'all';
  const f = S.fmtFilter;
  const list = S.moldes.filter((m) => f === 'all' || usesAccount(m, f));
  const accs = [
    ...S.channels.map((c) => ({ key: 'ch:' + c.id, name: c.title, img: c.thumbnail, plat: 'youtube', tag: 'Canal do YouTube' })),
    ...S.profiles.map((p) => ({ key: 'pf:' + p.id, name: p.handle || p.name, img: p.avatar, plat: p.platform, tag: platName(p.platform) + (p.connected ? ' · conectado' : ' · não conectado'), profile: p })),
  ];
  const accId = f === 'all' ? null : f.slice(3);
  const refs = S.myLinks.filter((r) => (accId ? r.channelId === accId : !r.channelId));
  const acc = f === 'all' ? null : accountOf(f);
  $('#v-formatos').innerHTML = `
  <div class="bar">
    <div class="h1" style="margin:0">Formatos <small>${S.moldes.length}</small></div>
    <div class="sp"></div>
    <button class="btn sm pri" data-act="newfmt">+ Novo formato</button>
  </div>
  <div class="accbar">
    <button class="acc ${f === 'all' ? 'on' : ''}" data-acc="all"><span class="av all">★</span>Todos<small>${S.moldes.length}</small></button>
    ${accs.map((a) => `<button class="acc ${f === a.key ? 'on' : ''}" data-acc="${a.key}" title="${esc(a.tag)}"><span class="av ${a.plat}">${a.img ? `<img src="${esc(a.img)}" alt="">` : esc(PLAT_IC[a.plat])}</span>${esc(a.name)}${a.profile ? `<span class="dot ${a.profile.connected ? 'on' : ''}"></span>` : ''}<small>${S.moldes.filter((m) => usesAccount(m, a.key)).length}</small>${a.profile ? `<i class="x" data-pfmenu="${a.profile.id}" title="Conectar / remover">⋯</i>` : ''}</button>`).join('')}
    <button class="acc add" data-act="addProfile">+ Perfil</button>
    <button class="acc add" data-act="connect">+ Canal do YouTube</button>
  </div>
  ${list.length ? `<div class="fgrid">${list.map((m) => `<button class="fcard" data-fmt="${m.id}">${coverHtml(m)}<b>${esc(m.name)}</b>${m.approved === false ? '<em class="badge">aprovar prévia</em>' : ''}</button>`).join('')}</div>`
    : f === 'all' ? `<div class="empty"><b>Nenhum formato ainda</b>Mande 3 vídeos de referência: a IA estuda a câmera, o roteiro e as animações e monta o formato para você aprovar.<div style="margin-top:14px"><button class="btn pri" data-act="newfmt">+ Criar o primeiro formato</button></div></div>`
    : `<div class="empty"><b>Nenhum formato nesta conta</b>Abra um formato e marque esta conta em “Onde postar”.</div>`}
  ${f === 'all' ? ytGallery() + animGallery() : ''}
  <div class="refsec">
    <div class="h3" style="margin:26px 0 10px">${LINK_ICON.replace('<svg', '<svg width="15" height="15"')} Vídeos de referência ${acc ? `de <b>${esc(acc.title || acc.handle || acc.name)}</b>` : '<span class="hint">sem canal · escolha um canal acima para ver os dele</span>'}</div>
    <form class="paste" id="refForm"><textarea name="text" placeholder="Cole links de vídeos (YouTube, TikTok, Instagram, Facebook), um por linha. Ctrl+Enter adiciona." spellcheck="false"></textarea><div class="acts"><button class="btn pri" type="submit">Adicionar${acc ? ' a este canal' : ''}</button></div></form>
    ${refs.length ? `<div class="vgrid">${refs.map(refCard).join('')}</div>` : '<p class="hint" style="margin:4px 0 0">Nenhuma referência aqui ainda. Depois de colar, clique em <b>Analisar</b>: a IA identifica personagens, cenários, câmera e roteiro.</p>'}
  </div>`;
};
// Estilos para YouTube (18 estilos de edição de vídeos narrados, bons para vídeos longos).
const ytStyles = () => S.styles.filter((s) => s.group === 'youtube');
const ytCover = (s) => `<span class="cv"><img src="${esc(s.preview)}.jpg" loading="lazy" alt="">${S.moldes.some((m) => m.styleId === s.id) ? '<em class="badge ok">em uso</em>' : ''}</span>`;
function ytGallery() {
  const list = ytStyles();
  if (!list.length) return '';
  const card = (s) => `<button class="fcard anim yt" data-yt="${esc(s.id)}">${ytCover(s)}<b>${esc(s.name)}</b><small>${esc(s.about || '')}</small></button>`;
  const vid = list.filter((s) => s.media), rest = list.filter((s) => !s.media);
  return `<div class="h3" style="margin:30px 0 10px">Com vídeos reais <span class="hint">narração sobre vídeos do Pixabay, que trocam a cada 6 segundos mais ou menos; alguns intercalam fotos</span></div>
  <div class="fgrid">${vid.map(card).join('')}</div>
  <div class="h3" style="margin:30px 0 10px">Com fotos ou fundo liso <span class="hint">vídeos narrados de qualquer duração (até 10 min ou mais)</span></div>
  <div class="fgrid">${rest.map(card).join('')}</div>`;
}
const MEDIA = [['mix', 'Vídeos e fotos'], ['video', 'Só vídeos'], ['photo', 'Só fotos']];
function ytFormatDialog(s) {
  if (!s) return;
  const photos = s.bgType === 'stock';
  let kind = 'long';
  let media = s.media || 'photo';
  const { el, close } = modal('Novo formato para YouTube', `
    <div class="ytprev"><video src="${esc(s.preview)}.mp4" autoplay loop muted playsinline></video></div>
    <div class="h3" style="margin:0">${esc(s.name)}</div>
    <p class="soft" style="margin:0;font-size:12.5px;line-height:1.6">${esc(s.about)}</p>
    ${photos ? '<p class="hint" id="yfPex" style="margin:0">Este estilo usa vídeos ou fotos de banco de imagens. <b>Para eles aparecerem, cole a chave do Pixabay (grátis) em Configurações</b>; sem ela o fundo vira um degradê.</p>' : ''}
    ${photos ? `<div class="f"><span>O que aparece no fundo</span><div class="seg solid" id="yfMedia">${MEDIA.map(([v, l]) => `<button type="button" data-media="${v}" class="${media === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>` : ''}
    <label class="f">Nome do formato<input id="yfName" maxlength="60" value="" placeholder="ex.: Mistérios da história"></label>
    <label class="f">Tema geral do canal <span class="hint">opcional</span><input id="yfNiche" maxlength="200" placeholder="ex.: curiosidades históricas pouco conhecidas"></label>
    <div class="f"><span>Formato do vídeo</span><div class="seg solid" id="yfKind"><button type="button" data-kind="long" class="on">Horizontal · 16:9 (YouTube)</button><button type="button" data-kind="vertical">Vertical · 9:16 (Shorts, Reels, TikTok)</button></div></div>
    <label class="f">Duração<select id="yfDur"></select></label>
    <label class="f">Voz do narrador<select id="yfVoice">${voiceOptions('edge:pt-BR-AntonioNeural')}</select></label>`,
    '<button class="btn" data-close>Cancelar</button><button class="btn pri" data-yfok>Criar e escrever o vídeo</button>', { wide: true });
  const durs = () => (kind === 'long' ? [[3, '3 minutos'], [5, '5 minutos'], [8, '8 minutos'], [10, '10 minutos'], [12, '12 minutos'], [15, '15 minutos'], [20, '20 minutos']] : [[0.5, '30 segundos'], [1, '1 minuto'], [2, '2 minutos'], [3, '3 minutos']]);
  const drawDur = () => { const def = kind === 'long' ? 10 : 1; el.querySelector('#yfDur').innerHTML = durs().map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join(''); };
  drawDur();
  setTimeout(() => el.querySelector('#yfName').focus(), 60);
  if (photos) api('/api/config').then((c) => { const h = el.querySelector('#yfPex'); if ((c.pixabayKey || c.pexelsKey) && h) h.remove(); }).catch(() => {});
  el.addEventListener('click', (e) => {
    const md = e.target.closest('#yfMedia [data-media]');
    if (md) { media = md.dataset.media; el.querySelectorAll('#yfMedia button').forEach((b) => b.classList.toggle('on', b === md)); return; }
    const k = e.target.closest('#yfKind [data-kind]');
    if (k) { kind = k.dataset.kind; el.querySelectorAll('#yfKind button').forEach((b) => b.classList.toggle('on', b === k)); return drawDur(); }
    const ok = e.target.closest('[data-yfok]');
    if (!ok) return;
    const name = el.querySelector('#yfName').value.trim();
    if (!name) { el.querySelector('#yfName').focus(); return toast('Dê um nome ao formato.', true); }
    busy(ok, async () => {
      const m = await api('/api/moldes', { method: 'POST', body: { name, niche: el.querySelector('#yfNiche').value.trim(), styleId: s.id, media: photos ? media : null, icon: '🎬', kind, durationMin: Number(el.querySelector('#yfDur').value), voice: el.querySelector('#yfVoice').value, platforms: kind === 'vertical' ? ['shorts', 'instagram', 'tiktok'] : ['youtube'] } });
      await load.moldes();
      close();
      refreshFormatos();
      produceDialog(m);
    });
  });
}

// Estilos de animação (12 modelos prontos): um clique cria o formato.
const animStyles = () => S.styles.filter((s) => s.engine === 'estilo');
function animGallery() {
  const list = animStyles();
  if (!list.length) return '';
  return `<div class="h3" style="margin:30px 0 10px">Estilos de animação <span class="hint">modelos prontos: escolha um, escreva a história e o Faísca faz o vídeo inteiro (roteiro, vozes, música e animação)</span></div>
  <div class="fgrid">${list.map((s) => `<button class="fcard anim" data-anim="${esc(s.id)}"><span class="cv" style="background:linear-gradient(135deg, ${esc(s.bgColors[0])}, ${esc(s.bgColors[1])})">${s.preview ? `<img src="${esc(s.preview)}.jpg" loading="lazy" alt="Exemplo do estilo ${esc(s.name)}">` : `<span class="ic">${esc(s.icon || '🎬')}</span>`}${S.moldes.some((m) => m.styleId === s.id) ? '<em class="badge ok">em uso</em>' : ''}</span><b>${esc(s.name.replace(/^Animação /, ''))}</b><small>${esc(s.about || '')}</small></button>`).join('')}</div>`;
}
function animFormatDialog(s) {
  if (!s) return;
  const short = s.name.replace(/^Animação /, '');
  let kind = 'vertical';
  const { el, close } = modal(`Novo formato · ${esc(short)}`, `
    ${s.preview ? `<div class="ytprev"><img src="${esc(s.preview)}.jpg" alt="Exemplo do estilo"></div>` : ''}
    <div class="prodhead"><div class="soft" style="font-size:12.5px;line-height:1.6">${esc(s.about)}<br>A IA escreve a história com personagens e cenários, cada personagem ganha uma voz, a música é composta para o clima da história e a animação é feita do zero neste estilo.</div></div>
    <label class="f">Nome do formato<input id="afName" maxlength="60" value="${esc('Histórias em ' + short)}"></label>
    <div class="f"><span>Formato do vídeo</span><div class="seg solid" id="afKind"><button type="button" data-kind="vertical" class="on">Vertical · 9:16 (Shorts, Reels, TikTok)</button><button type="button" data-kind="long">Horizontal · 16:9</button></div></div>
    <label class="f">Duração<select id="afDur">${[[0.5, '30 segundos'], [1, '1 minuto'], [1.5, '1 minuto e meio'], [2, '2 minutos'], [3, '3 minutos']].map(([v, l]) => `<option value="${v}" ${v === 1 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f">Voz do narrador <span class="hint">os personagens ganham vozes próprias</span><select id="afVoice">${voiceOptions('edge:pt-BR-AntonioNeural')}</select></label>
    <p class="hint" style="margin:0">A IA escreve a animação e o Faísca grava quadro a quadro: um vídeo de 1 minuto costuma levar de 30 a 40 minutos. Depois de começar, você vê o tempo de cada etapa na aba Upload.</p>`,
    '<button class="btn" data-close>Cancelar</button><button class="btn pri" data-afok>Criar e escrever a história</button>');
  el.addEventListener('click', (e) => {
    const k = e.target.closest('#afKind [data-kind]');
    if (k) { kind = k.dataset.kind; el.querySelectorAll('#afKind button').forEach((b) => b.classList.toggle('on', b === k)); return; }
    const ok = e.target.closest('[data-afok]');
    if (!ok) return;
    const name = el.querySelector('#afName').value.trim();
    if (!name) return el.querySelector('#afName').focus();
    busy(ok, async () => {
      const m = await api('/api/moldes', { method: 'POST', body: { name, styleId: s.id, icon: s.icon, kind, durationMin: Number(el.querySelector('#afDur').value), voice: el.querySelector('#afVoice').value, platforms: kind === 'vertical' ? ['shorts', 'instagram', 'tiktok'] : ['youtube'] } });
      await load.moldes();
      close();
      refreshFormatos();
      produceDialog(m);
    });
  });
}
function refCard(r) {
  const a = r.analysis;
  const running = [...TASKS.values()].some((t) => t.refId === r.id && t.status === 'rodando');
  const thumb = r.thumbnail ? `<img src="${esc(r.thumbnail)}" loading="lazy" alt="">` : `<span class="noth">${esc(r.platform || 'link')}</span>`;
  return `<div class="vcard" data-ref="${r.id}">
    <div class="chips">${a ? `<span class="chip strong">${a.characters?.length || 0} personagens</span><span class="chip">${a.settings?.length || 0} cenários</span>${r.rhythm ? `<span class="chip">plano ${nf(r.rhythm.avgShotSec, 1)}s</span>` : ''}` : r.views != null ? `<span class="chip">${compact(r.views)} views</span>` : ''}</div>
    <button class="menu-btn" data-refdel="${r.id}" title="Remover">✕</button>
    <a class="th" href="${esc(r.url)}" target="_blank" rel="noopener">${thumb}${r.durationSec ? `<span class="dur">${dur(r.durationSec)}</span>` : ''}</a>
    <div class="t" title="${esc(r.title)}">${esc(r.title)}</div>
    <div class="refacts">${a ? `<button class="btn xs" data-refview="${r.id}">Ver análise</button><button class="btn xs pri" data-refour="${r.id}">Fazer nossa versão</button>` : `<button class="btn xs pri" data-refan="${r.id}" ${running ? 'disabled' : ''}>${running ? 'Analisando…' : 'Analisar'}</button>`}</div>
  </div>`;
}

$('#v-formatos').addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id !== 'refForm') return;
  const text = e.target.text.value.trim();
  if (!text) return e.target.text.focus();
  busy($('button[type=submit]', e.target), async () => {
    const r = await api('/api/refs', { method: 'POST', body: { text, channelId: S.fmtFilter === 'all' ? null : S.fmtFilter.slice(3) } });
    await load.myLinks();
    render.formatos();
    toast([r.added ? `${r.added} vídeo(s) adicionado(s)` : '', r.duplicates ? `${r.duplicates} já estava(m) aqui` : ''].filter(Boolean).join(' · ') || 'Nada novo.');
  });
});
$('#v-formatos').addEventListener('keydown', (e) => { if (e.target.name === 'text' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.form.requestSubmit(); } });
$('#v-formatos').addEventListener('click', async (e) => {
  const pm = e.target.closest('[data-pfmenu]');
  if (pm) { e.stopPropagation(); return profileMenu(pm, profileOf(pm.dataset.pfmenu)); }
  const yf = e.target.closest('[data-yt]');
  if (yf) return ytFormatDialog(styleOf(yf.dataset.yt));
  const af = e.target.closest('[data-anim]');
  if (af) return animFormatDialog(styleOf(af.dataset.anim));
  const fm = e.target.closest('[data-fmt]');
  if (fm) { const m = moldeOf(fm.dataset.fmt); return m.approved === false ? formatoEditor(m) : produceDialog(m); }
  const acc = e.target.closest('[data-acc]');
  if (acc) {
    if (S.fmtFilter === acc.dataset.acc) return;
    S.fmtFilter = acc.dataset.acc;
    render.formatos();
    return animateIn($('#v-formatos'));
  }
  const an = e.target.closest('[data-refan]');
  if (an) return busy(an, async () => { const t = await api(`/api/refs/${an.dataset.refan}/analyze`, { method: 'POST' }); TASKS.set(t.id, t); render.formatos(); watchTask(t, async () => { await load.myLinks(); refreshFormatos(); const r = S.myLinks.find((x) => x.id === an.dataset.refan); if (r) analysisDialog(r); }); });
  const vw = e.target.closest('[data-refview]');
  if (vw) return analysisDialog(S.myLinks.find((x) => x.id === vw.dataset.refview));
  const our = e.target.closest('[data-refour]');
  if (our) { const r = S.myLinks.find((x) => x.id === our.dataset.refour); return pickFormato(our, (m) => produceDialog(m, { brief: `Nossa versão de "${r.title}": mesma estrutura e linguagem, com nossos personagens e cenários.`, reference: r })); }
  const rd = e.target.closest('[data-refdel]');
  if (rd) { await api('/api/refs/' + rd.dataset.refdel, { method: 'DELETE' }); await load.myLinks(); return render.formatos(); }
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'newfmt') newFormatDialog();
  if (a === 'addProfile') profileDialog(() => render.formatos());
  if (a === 'connect') connectChannel(e.target.closest('button'));
});

// Análise de um vídeo de referência: personagens, cenários, câmera, roteiro, animação.
function analysisDialog(r) {
  const a = r.analysis;
  if (!a) return;
  const rh = r.rhythm;
  const { el, close } = modal(`Análise: ${esc(r.title)}`, `
    <p class="soft" style="margin:0">${esc(a.summary)}</p>
    ${rh ? `<div class="chips" style="position:static"><span class="chip">${rh.cuts} cortes em ${rh.analyzedSec}s</span><span class="chip">${nf(rh.cutsPerMinute, 1)} cortes/min</span><span class="chip">plano médio ${nf(rh.avgShotSec, 1)}s</span><span class="chip">idioma ${esc(a.language)}</span></div>` : ''}
    <div class="h3">Personagens</div>
    ${a.characters?.length ? a.characters.map((c, i) => `<div class="anrow"><div><b>${esc(c.name)}</b> <span class="mut">${esc(c.role)}${c.isMain ? ' · principal' : ''}</span><div class="soft">${esc(c.appearance)}</div><div class="mut">${esc(c.personality)}</div></div><button class="btn xs" data-savechar="${i}">Salvar como meu personagem</button></div>`).join('') : '<p class="hint" style="margin:0">Nenhum personagem identificado.</p>'}
    <div class="h3">Cenários</div>
    ${a.settings?.length ? a.settings.map((s, i) => `<div class="anrow"><div><b>${esc(s.name)}</b><div class="soft">${esc(s.description)}</div></div><button class="btn xs" data-savecen="${i}">Salvar cenário</button></div>`).join('') : '<p class="hint" style="margin:0">Nenhum cenário identificado.</p>'}
    <details class="more" open><summary>Câmera</summary><p class="soft">${esc(a.camera?.notes)}</p><div class="mut">Enquadramentos: ${esc((a.camera?.shotTypes || []).join(', '))} · Movimentos: ${esc((a.camera?.moves || []).join(', '))} · Transições: ${esc((a.camera?.transitions || []).join(', '))}</div></details>
    <details class="more"><summary>Animação</summary><p class="soft">${esc(a.animation?.technique)}</p><p class="soft">${esc(a.animation?.characterLook)}</p><p class="soft">${esc(a.animation?.motionNotes)}</p><p class="soft">${esc(a.animation?.detailNotes)}</p></details>
    <details class="more"><summary>Roteiro</summary><p class="soft"><b>Gancho:</b> ${esc(a.script?.hook)}</p><p class="soft"><b>Estrutura:</b> ${esc(a.script?.structure)}</p><p class="soft"><b>Narração:</b> ${esc(a.script?.narration)}</p><ol class="soft">${(a.script?.beats || []).map((b) => `<li>${esc(b)}</li>`).join('')}</ol></details>`,
    '<button class="btn" data-close>Fechar</button><button class="btn pri" data-our>Fazer nossa versão</button>', { wide: true });
  el.addEventListener('click', async (e) => {
    const sc = e.target.closest('[data-savechar]');
    if (sc) {
      const c = a.characters[+sc.dataset.savechar];
      return busy(sc, async () => { const r2 = await api('/api/characters', { method: 'POST', body: { name: c.name, about: [c.role, c.personality].filter(Boolean).join(' — '), appearance: c.appearance, fromRef: r.id } }); await load.characters(); watchTask(r2.task, async () => { await load.characters(); refreshFormatos(); }); sc.textContent = '✓ Salvo (desenhando…)'; sc.disabled = true; });
    }
    const sn = e.target.closest('[data-savecen]');
    if (sn) {
      const s = a.settings[+sn.dataset.savecen];
      return busy(sn, async () => { const r2 = await api('/api/cenarios', { method: 'POST', body: { name: s.name, about: s.description } }); await load.cenarios(); watchTask(r2.task, async () => { await load.cenarios(); refreshFormatos(); }); sn.textContent = '✓ Salvo (desenhando…)'; sn.disabled = true; });
    }
    if (e.target.closest('[data-our]')) { const b = e.target.closest('[data-our]'); pickFormato(b, (m) => { close(); produceDialog(m, { brief: `Nossa versão de "${r.title}": mesma estrutura e linguagem, com nossos personagens e cenários.`, reference: r }); }); }
  });
}

// Formato novo: 3 vídeos de referência → a IA monta tudo → prévia para aprovar.
function newFormatDialog() {
  let kind = 'vertical';
  const { el, close } = modal('Novo formato', `
    <p class="soft" style="margin:0">Mande <b>3 vídeos de referência</b> do estilo que você quer. A IA mede os cortes de câmera, estuda o roteiro e principalmente as animações (silhuetas, movimento, detalhes dos cenários), sugere personagens e cenários, e monta um estilo de edição fiel. No fim sai uma <b>prévia</b> para você aprovar ou ajustar com um prompt.</p>
    <label class="f">Vídeo 1<input data-url placeholder="https://..."></label>
    <label class="f">Vídeo 2<input data-url placeholder="https://..."></label>
    <label class="f">Vídeo 3<input data-url placeholder="https://..."></label>
    <div class="cols"><label class="f">Nome do formato<input id="nfName" maxlength="60" placeholder="ex.: Lendas do mar animadas"></label><label class="f">Nome do canal<input id="nfChannel" maxlength="80"></label></div>
    <div class="f"><span>Idioma dos vídeos novos</span>${langPicker('português do Brasil')}</div>
    <label class="chk"><input type="checkbox" id="nfTr" checked> Traduzir: escrever no idioma escolhido (desmarque para manter o idioma original das referências)</label>
    <div class="seg solid" id="nfKind"><button type="button" data-kind="vertical" class="on">Vertical 9:16 (Shorts, Reels, TikTok)</button><button type="button" data-kind="long">Vídeo longo 16:9</button></div>`,
    '<button class="btn" data-blank style="margin-right:auto">Criar em branco</button><button class="btn" data-close>Cancelar</button><button class="btn pri" data-go>Analisar e criar</button>', { wide: true });
  el.addEventListener('click', (e) => {
    if (langClick(e, el)) return;
    const k = e.target.closest('#nfKind [data-kind]');
    if (k) { kind = k.dataset.kind; $$('#nfKind button', el).forEach((b) => b.classList.toggle('on', b === k)); return; }
    if (e.target.closest('[data-blank]')) { close(); return formatoEditor(null); }
    const g = e.target.closest('[data-go]');
    if (!g) return;
    const urls = $$('[data-url]', el).map((i) => i.value.trim()).filter(Boolean);
    if (!urls.length) return toast('Cole pelo menos um link (o ideal são 3).', true);
    const plats = Object.keys(S.platforms).filter((p) => S.platforms[p].kind === kind);
    busy(g, async () => {
      const t = await api('/api/moldes/from-refs', { method: 'POST', body: { urls, name: $('#nfName', el).value.trim(), channelName: $('#nfChannel', el).value.trim(), ...langValue(el), translate: $('#nfTr', el).checked, kind, platforms: kind === 'vertical' ? plats.filter((p) => p !== 'facebook') : plats, durationMin: kind === 'vertical' ? 1 : 8 } });
      close();
      toast('Analisando as referências. Isso leva alguns minutos; acompanhe no canto da tela.');
      watchTask(t, async (res) => {
        await Promise.all([load.moldes(), load.styles(), load.characters(), load.cenarios()]);
        refreshFormatos();
        const m = moldeOf(res.moldeId);
        if (m) formatoEditor(m);
      });
    });
  });
}

// Escolher um formato (ex.: a partir de um link de referência).
function pickFormato(anchor, cb) {
  if (!S.moldes.length) return toast('Crie um formato primeiro (+ Novo formato).', true);
  const pop = popover(anchor, `<div class="sec">Fazer com qual formato?</div><div class="scroll">${S.moldes.map((m) => `<button class="it" data-pf="${m.id}">${esc(m.icon || '🎬')} ${esc(m.name)}</button>`).join('')}</div>`, { align: 'right' });
  pop.onclick = (ev) => { const b = ev.target.closest('[data-pf]'); if (b) { closePop(); cb(moldeOf(b.dataset.pf)); } };
}

// Seletor de idioma: Português · Inglês · Outra língua.
function langPicker(cur) {
  const quick = LANGS.slice(0, 2);
  const other = !quick.some(([v]) => v === cur);
  return `<div class="langpick"><div class="seg solid">${quick.map(([v, c, l]) => `<button type="button" data-lang="${esc(v)}" data-code="${c}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}<button type="button" data-lang="other" class="${other ? 'on' : ''}">Outra língua</button></div>
    <select class="pill langsel ${other ? '' : 'hidden'}">${LANGS.slice(2).map(([v, c, l]) => `<option value="${esc(v)}" data-code="${c}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
}
function langValue(root) {
  const on = $('.langpick [data-lang].on', root);
  if (!on || on.dataset.lang === 'other') { const o = $('.langsel', root).selectedOptions[0]; return { language: o.value, languageCode: o.dataset.code }; }
  return { language: on.dataset.lang, languageCode: on.dataset.code };
}
function langClick(e, root) {
  const b = e.target.closest('.langpick [data-lang]');
  if (!b) return false;
  $$('.langpick [data-lang]', root).forEach((x) => x.classList.toggle('on', x === b));
  $('.langsel', root).classList.toggle('hidden', b.dataset.lang !== 'other');
  return true;
}

const platButtons = (keys, on) => keys.map((k) => `<button type="button" class="plat ${on.includes(k) ? 'on' : ''}" data-plat="${k}"><span class="pi ${k}">${PLAT_IC[k]}</span><span><b>${esc(platName(k))}</b><small>${platInfo(k)}</small></span></button>`).join('');
const accChip = (kind, id, label, av, avClass, on) => `<label class="acc ${on ? 'on' : ''}"><input type="checkbox" data-chk="${kind}" value="${id}" ${on ? 'checked' : ''}><span class="av ${avClass}">${av}</span>${esc(label)}</label>`;
const voiceOptions = (cur, empty = '') => (empty ? `<option value="" ${!cur ? 'selected' : ''}>${esc(empty)}</option>` : '') + (cur && !S.voices.some((v) => v.id === cur) ? `<option value="${esc(cur)}" selected>${esc(cur.split(':').slice(1).join(':') || cur)} — indisponível agora${cur.startsWith('voicestudio:') ? ' (abra o VoiceStudio)' : ''}</option>` : '')
  + (S.voices.map((v) => `<option value="${esc(v.id)}" ${cur === v.id ? 'selected' : ''}>${esc(v.label)}</option>`).join('') || '<option value="">Nenhuma voz encontrada</option>');

// Seleção de personagens/cenários dentro de um diálogo (com "+ novo").
function bindPicks(el, sets, redraw) {
  el.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (p) { const s = sets[p.dataset.pick]; s.has(p.dataset.id) ? s.delete(p.dataset.id) : s.add(p.dataset.id); p.classList.toggle('on'); return; }
    const n = e.target.closest('[data-new]');
    if (n) {
      const kind = n.dataset.new;
      (kind === 'cast' ? characterDialog : cenarioDialog)(null, (x) => { sets[kind].add(x.id); redraw(); });
    }
  });
}

function formatoEditor(m) {
  const d = m ? structuredClone(m) : { icon: '🎬', styleId: 'base', kind: 'vertical', platforms: ['shorts', 'instagram', 'tiktok'], durationMin: 1, language: 'português do Brasil', voice: 'edge:pt-BR-AntonioNeural', voiceRate: 0, castIds: [], cenarioIds: [], channelIds: [], profileIds: [], postTimes: '12:00', privacy: 'public', categoryId: '1', translate: true };
  let kind = d.kind || (d.format === '9:16' ? 'vertical' : 'long');
  let plats = [...(d.platforms || [])];
  const selCh = new Set(d.channelIds || []);
  const selPf = new Set(d.profileIds || []);
  const sets = { cast: new Set(d.castIds || []), cen: new Set(d.cenarioIds || []) };
  let coverFile = null;
  const st = styleOf(d.styleId);
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const previewBox = () => !m ? '' : `<div class="fprev">
      <div class="vid">${d.preview ? `<video src="${esc(d.preview)}" controls loop playsinline preload="metadata"></video>` : `<div class="noprev">${d.previewError ? `Falhou: ${esc(d.previewError)}` : 'Sem prévia ainda'}</div>`}</div>
      <div class="side"><div class="h3" style="margin-top:0">Prévia do formato ${d.approved === false ? '<em class="badge">esperando aprovação</em>' : d.approved ? '<em class="badge ok">aprovado</em>' : ''}</div>
        <p class="hint" style="margin:0">Para aprovar, confira: <b>movimentos fluidos</b> · <b>troca de câmera</b> · <b>silhueta dos personagens</b> · <b>detalhamento dos cenários</b>.</p>
        <textarea id="fpFeedback" rows="3" placeholder="Não ficou bom? Diga o que mudar. ex.: câmera mais lenta, mais closes no personagem, cenário mais escuro, cortes mais rápidos…"></textarea>
        <div class="row"><button type="button" class="btn sm" data-fp="adjust">Ajustar com prompt</button><button type="button" class="btn sm" data-fp="render">↻ Gerar prévia</button><button type="button" class="btn sm pri" data-fp="approve">✓ Aprovar formato</button></div>
        ${d.adjustments?.length ? `<div class="mut" style="font-size:12px">Último ajuste: ${esc(d.adjustments[d.adjustments.length - 1].explanation || d.adjustments[d.adjustments.length - 1].feedback)}</div>` : ''}</div></div>`;
  const { el, close } = modal(m ? `Formato: ${esc(m.name)}` : 'Novo formato em branco', `
    <form id="ff" class="body" style="padding:0" autocomplete="off">
      ${previewBox()}
      <div class="fhead">
        <div class="cvbox"><span id="ffCover">${coverHtml(d)}</span>
          <div class="row"><button type="button" class="btn xs" id="ffCoverPick">Escolher capa</button><button type="button" class="btn xs ghost ${d.cover ? '' : 'hidden'}" id="ffCoverDel">Tirar capa</button></div></div>
        <div class="fmain">
          <label class="f">Nome do formato<input name="name" required maxlength="60" value="${esc(d.name || '')}" placeholder="ex.: Lendas do mar animadas"></label>
          <label class="f">Nome do canal <span class="hint">como a narração se refere ao canal</span><input name="channelName" maxlength="80" value="${esc(d.channelName || '')}"></label>
          <div class="f"><span>Idioma</span>${langPicker(d.language)}</div>
          <label class="chk"><input type="checkbox" name="translate" ${d.translate !== false ? 'checked' : ''}> Traduzir para este idioma ${d.refLanguage ? `<span class="hint">(as referências estão em ${esc(d.refLanguage)})</span>` : ''}</label>
        </div>
      </div>
      <div class="emojis">${EMOJIS.map((x) => `<button type="button" data-emoji="${x}" class="${d.icon === x ? 'on' : ''}">${x}</button>`).join('')}</div>
      <input type="hidden" name="icon" value="${esc(d.icon || '🎬')}">

      <div class="h3">Personagens principais <span class="hint">os donos da história; cada um com a sua voz (aba Personagens)</span></div>
      <div id="ffCast"></div>
      <div class="h3">Cenários</div>
      <div id="ffCen"></div>

      <div class="h3">Onde postar</div>
      <div class="seg solid" id="ffKind"><button type="button" data-kind="vertical" class="${kind === 'vertical' ? 'on' : ''}">Vertical · 9:16 (Shorts, Reels, TikTok)</button><button type="button" data-kind="long" class="${kind === 'long' ? 'on' : ''}">Vídeo longo · 16:9</button></div>
      <div class="plats" id="ffPlats"></div>
      <div id="ffAccounts"></div>
      <div class="cols">
        <label class="f">Duração (min) <span class="hint" id="ffMax"></span><input name="durationMin" type="number" min="0.25" step="0.25" value="${esc(d.durationMin)}"></label>
        <label class="f">Horários de postagem<input name="postTimes" value="${esc(d.postTimes || '12:00')}" placeholder="12:00, 18:00"></label>
        <label class="f">Visibilidade no YouTube<select name="privacy">${opt([['public', 'Público'], ['unlisted', 'Não listado'], ['private', 'Privado']], d.privacy || 'public')}</select></label>
        <label class="f">Categoria no YouTube<select name="categoryId">${opt(CATS, d.categoryId || '1')}</select></label>
      </div>
      <label class="chk"><input type="checkbox" name="autoUpload" ${d.autoUpload ? 'checked' : ''}> Depois de aprovado, postar sozinho no YouTube (respeitando a cota diária)</label>

      <div class="h3">Narrador</div>
      <div class="cols" style="align-items:end"><label class="f" style="grid-column:span 2">Voz do narrador<select name="voice">${voiceOptions(d.voice)}</select></label><label class="f">Velocidade<input name="voiceRate" type="number" min="-5" max="5" value="${esc(d.voiceRate ?? 0)}"></label><button type="button" class="btn" id="ffTest">▶ Testar voz</button></div>

      <div class="h3">Contexto base</div>
      <label class="f"><span class="hint" style="margin:0">O mundo e as condições em que tudo acontece: época, lugar, regras. A IA segue isso em todos os vídeos.</span><textarea name="baseContext" rows="4">${esc(d.baseContext || '')}</textarea></label>

      <details class="more" ${m?.styleId && m.styleId !== 'base' ? '' : 'open'}><summary>Estilo de edição: ${esc(st?.name || 'padrão (história animada)')}${st?.learnedFrom ? ` <span class="hint">aprendido de ${esc(st.learnedFrom.slice(0, 80))}</span>` : ''}</summary>
        <label class="f">Guia de animação e câmera<textarea name="animationGuide" rows="4" placeholder="Como a câmera e os personagens se movem neste formato">${esc(d.animationGuide || '')}</textarea></label>
        <label class="f">Guia de roteiro<textarea name="scriptGuide" rows="4" placeholder="Gancho, estrutura, narrador, ritmo das frases">${esc(d.scriptGuide || '')}</textarea></label>
      </details>
      <details class="more"><summary>Roteiro: tema geral, público, tom e chamada para ação</summary>
        <div class="cols"><label class="f">Tema geral<input name="niche" value="${esc(d.niche || '')}"></label><label class="f">Público<input name="audience" value="${esc(d.audience || '')}"></label><label class="f">Tom<input name="tone" value="${esc(d.tone || '')}"></label></div>
        <label class="f">Chamada para ação<input name="cta" value="${esc(d.cta || '')}" placeholder="ex.: seguir o perfil para a parte 2"></label>
        <label class="f">Instruções extras para o roteiro<textarea name="extra" rows="2">${esc(d.extra || '')}</textarea></label>
      </details>
      <details class="more"><summary>Produto vendido (Kiwify)</summary>
        <div class="cols"><label class="f">Produto<input name="productName" value="${esc(d.productName || '')}"></label><label class="f">ID do produto na Kiwify<input name="kiwifyProductId" value="${esc(d.kiwifyProductId || '')}" placeholder="opcional"></label></div>
      </details>
    </form>`,
    `${m ? '<button class="btn danger" data-fdel style="margin-right:auto">Apagar formato</button>' : ''}<button class="btn" data-close>Cancelar</button><button class="btn pri" data-fsave>Salvar formato</button>`, { wide: true });
  const f = $('#ff', el);
  const drawPicks = () => {
    $('#ffCast', el).innerHTML = pickChips(S.characters, sets.cast, 'cast', 'Personagem');
    $('#ffCen', el).innerHTML = pickChips(S.cenarios, sets.cen, 'cen', 'Cenário');
  };
  bindPicks(el, sets, drawPicks);
  const drawAccounts = () => {
    const yt = plats.some((k) => S.platforms[k]?.account === 'channel');
    const pfPlats = plats.filter((k) => S.platforms[k]?.account === 'profile');
    let h = '';
    if (yt) h += `<div class="f"><span>Canais do YouTube com este formato</span><div class="accpick">${S.channels.map((c) => accChip('ch', c.id, c.title, c.thumbnail ? `<img src="${esc(c.thumbnail)}" alt="">` : 'YT', 'youtube', selCh.has(c.id))).join('')}<button type="button" class="acc add" data-act="connect">+ Conectar canal</button></div></div>`;
    if (pfPlats.length) {
      const list = S.profiles.filter((p) => pfPlats.includes(p.platform));
      h += `<div class="f"><span>Perfis com este formato</span><div class="accpick">${list.map((p) => accChip('pf', p.id, (p.handle || p.name) + (p.connected ? ' ●' : ''), PLAT_IC[p.platform], p.platform, selPf.has(p.id))).join('')}<button type="button" class="acc add" data-act="addProfile">+ Perfil</button></div></div>`;
    }
    $('#ffAccounts', el).innerHTML = h;
  };
  const drawPlats = () => {
    const all = Object.keys(S.platforms).filter((k) => S.platforms[k].kind === kind);
    plats = plats.filter((k) => all.includes(k));
    if (!plats.length && all.length) plats = [all[0]];
    $('#ffPlats', el).innerHTML = platButtons(all, plats);
    const max = Math.min(...plats.map((k) => S.platforms[k].maxSec)) / 60;
    const inp = f.durationMin;
    inp.max = max;
    if (+inp.value > max) inp.value = max;
    $('#ffMax', el).textContent = `máx. ${durLabel(max)}`;
    drawAccounts();
  };
  drawPicks();
  drawPlats();
  const onChannels = () => drawAccounts();
  document.addEventListener('faisca-channels', onChannels);
  new MutationObserver((_, o) => { if (!el.isConnected) { document.removeEventListener('faisca-channels', onChannels); o.disconnect(); } }).observe(document.body, { childList: true });

  const collect = () => ({
    ...Object.fromEntries(new FormData(f)),
    ...langValue(el),
    kind, platforms: plats,
    castIds: [...sets.cast], cenarioIds: [...sets.cen],
    channelIds: [...selCh],
    profileIds: [...selPf].filter((id) => plats.includes(profileOf(id)?.platform)),
    autoUpload: f.autoUpload.checked,
    translate: f.translate.checked,
  });
  el.addEventListener('change', (e) => {
    const c = e.target.closest('[data-chk]');
    if (!c) return;
    const set = c.dataset.chk === 'ch' ? selCh : selPf;
    if (c.checked) set.add(c.value); else set.delete(c.value);
    c.closest('.acc').classList.toggle('on', c.checked);
  });
  el.addEventListener('click', async (e) => {
    if (langClick(e, el)) return;
    const fp = e.target.closest('[data-fp]');
    if (fp && m) {
      const k = fp.dataset.fp;
      if (k === 'approve') return busy(fp, async () => { await api(`/api/moldes/${m.id}`, { method: 'PUT', body: collect() }); await api(`/api/moldes/${m.id}/approve`, { method: 'POST' }); await load.moldes(); close(); refreshFormatos(); toast('Formato aprovado. Já dá para produzir com ele.'); });
      if (k === 'render') return busy(fp, async () => { await api(`/api/moldes/${m.id}`, { method: 'PUT', body: collect() }); const t = await api(`/api/moldes/${m.id}/preview`, { method: 'POST' }); close(); watchTask(t, async () => { await load.moldes(); formatoEditor(moldeOf(m.id)); }); });
      if (k === 'adjust') {
        const feedback = $('#fpFeedback', el).value.trim();
        if (!feedback) { $('#fpFeedback', el).focus(); return toast('Escreva o que quer mudar.', true); }
        return busy(fp, async () => { await api(`/api/moldes/${m.id}`, { method: 'PUT', body: collect() }); const t = await api(`/api/moldes/${m.id}/adjust`, { method: 'POST', body: { feedback } }); close(); toast('Ajustando o formato e gerando uma nova prévia…'); watchTask(t, async (r) => { await Promise.all([load.moldes(), load.styles()]); toast(r.explanation || 'Formato ajustado.'); formatoEditor(moldeOf(m.id)); }); });
      }
    }
    const em = e.target.closest('[data-emoji]');
    if (em) { f.icon.value = em.dataset.emoji; $$('[data-emoji]', el).forEach((b) => b.classList.toggle('on', b === em)); if (!coverFile && !d.cover) $('#ffCover .ic', el).textContent = em.dataset.emoji; return; }
    const kd = e.target.closest('#ffKind [data-kind]');
    if (kd) {
      if (kind === kd.dataset.kind) return;
      kind = kd.dataset.kind;
      $$('#ffKind button', el).forEach((b) => b.classList.toggle('on', b === kd));
      plats = [];
      f.durationMin.value = kind === 'vertical' ? 1 : 8;
      return drawPlats();
    }
    const pl = e.target.closest('#ffPlats [data-plat]');
    if (pl) {
      const k = pl.dataset.plat;
      if (plats.includes(k)) { if (plats.length > 1) plats = plats.filter((x) => x !== k); } else plats.push(k);
      return drawPlats();
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'connect') return connectChannel(e.target.closest('button'));
    if (act === 'addProfile') return profileDialog((p) => { if (plats.includes(p.platform)) selPf.add(p.id); drawAccounts(); });
    if (e.target.id === 'ffCoverPick') {
      const file = await pickFile('image/*');
      if (!file) return;
      coverFile = file;
      $('#ffCover', el).innerHTML = `<span class="cv"><img src="${URL.createObjectURL(file)}" alt=""></span>`;
      return $('#ffCoverDel', el).classList.remove('hidden');
    }
    if (e.target.id === 'ffCoverDel') {
      if (coverFile) coverFile = null;
      else if (m?.cover) { await api(`/api/moldes/${m.id}/cover`, { method: 'DELETE' }); await load.moldes(); refreshFormatos(); }
      d.cover = null;
      $('#ffCover', el).innerHTML = coverHtml({ ...d, icon: f.icon.value });
      return e.target.classList.add('hidden');
    }
    if (e.target.id === 'ffTest') return busy(e.target, async () => { const b = await api('/api/voices/test', { method: 'POST', body: { voice: f.voice.value, rate: f.voiceRate.value } }); new Audio(URL.createObjectURL(b)).play(); });
    if (e.target.closest('[data-fdel]') && confirm('Apagar este formato? Os vídeos já feitos com ele continuam na aba Upload.')) {
      await api('/api/moldes/' + m.id, { method: 'DELETE' });
      await load.moldes();
      close();
      return refreshFormatos();
    }
    const sv = e.target.closest('[data-fsave]');
    if (sv) {
      if (!f.reportValidity()) return;
      busy(sv, async () => {
        let saved = await api(m ? '/api/moldes/' + m.id : '/api/moldes', { method: m ? 'PUT' : 'POST', body: collect() });
        if (coverFile) saved = await api(`/api/moldes/${saved.id}/cover?name=${encodeURIComponent(coverFile.name)}`, { method: 'POST', body: coverFile });
        await load.moldes();
        close();
        refreshFormatos();
        toast('Formato salvo.');
      });
    }
  });
}

// Antes de produzir: prompt, idioma (traduzir ou não), elenco, cenários e onde postar.
function produceDialog(m, preset = {}) {
  if (!m) return;
  const ref = preset.reference || null;
  const t = { platforms: [...(m.platforms || [])], channelId: (m.channelIds || []).find((id) => channelOf(id)) || null, profileIds: (m.profileIds || []).filter((id) => profileOf(id)) };
  const sets = { cast: new Set(m.castIds || []), cen: new Set(m.cenarioIds || []) };
  const refChars = ref?.analysis?.characters || [];
  const { el, close } = modal(esc(m.name), `
    <div class="prodhead">${coverHtml(m)}<div><div class="soft" style="font-size:12.5px;line-height:1.6">${esc(styleOf(m.styleId)?.name || 'história animada')} · ${m.format === '9:16' ? 'vertical 9:16' : 'horizontal 16:9'} · ${durLabel(m.durationMin)}${m.approved === false ? ' · <b>formato ainda não aprovado</b>' : ''}${ref ? `<br>Referência: <b>${esc(ref.title)}</b>` : ''}</div></div></div>
    <label class="f">Prompt do vídeo: o que vai acontecer neste vídeo?<textarea id="pdBrief" rows="4" placeholder="ex.: O capitão encontra um navio abandonado no meio da tempestade e precisa decidir se entra nele.">${esc(preset.brief || '')}</textarea></label>
    ${ref ? '' : '<label class="f">Link do vídeo de referência <span class="hint">opcional · os 3 títulos e as 3 thumbs saem no modelo dele</span><input id="pdRef" inputmode="url" placeholder="https://www.youtube.com/watch?v=…"></label>'}
    ${styleOf(m.styleId)?.engine === 'estilo' ? `<p class="hint" style="margin:-4px 0 0">Estilo ${esc(styleOf(m.styleId).name.replace(/^Animação /, ''))}: a IA cria os personagens e os cenários da história. Se quiser usar os seus, marque abaixo.</p>` : ''}
    ${ref ? '' : '<label class="chk"><input type="checkbox" id="pdMulti"> Cada linha é um vídeo diferente</label>'}
    <div class="f"><span>Idioma deste vídeo</span>${langPicker(m.language)}</div>
    <label class="chk"><input type="checkbox" id="pdTr" ${m.translate !== false ? 'checked' : ''}> Traduzir para o idioma escolhido${ref?.analysis?.language ? ` <span class="hint">(a referência está em ${esc(ref.analysis.language)}; desmarque para manter)</span>` : ''}</label>
    <div class="h3">Personagens deste vídeo</div><div id="pdCast"></div>
    ${refChars.length ? `<div class="f"><span>Trocar os personagens da referência pelos meus</span>${refChars.map((c, i) => `<div class="maprow"><span><b>${esc(c.name)}</b> <small class="mut">${esc(c.role)}</small></span><span>→</span><select data-map="${i}"><option value="">(não usar)</option>${S.characters.map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join('')}</select></div>`).join('')}</div>` : ''}
    <div class="h3">Cenário</div><div id="pdCen"></div>
    <div class="f"><span>Onde postar</span><div class="plats" id="pdPlats"></div></div>
    <div id="pdAcc"></div>`,
    '<button class="btn" data-edit style="margin-right:auto">Editar formato</button><button class="btn" data-close>Cancelar</button><button class="btn" data-run="0">Adicionar à produção</button><button class="btn pri" data-run="1">Produzir agora</button>', { wide: true });
  const drawPicks = () => {
    $('#pdCast', el).innerHTML = pickChips(S.characters, sets.cast, 'cast', 'Personagem');
    $('#pdCen', el).innerHTML = pickChips(S.cenarios, sets.cen, 'cen', 'Cenário');
  };
  bindPicks(el, sets, drawPicks);
  const draw = () => {
    $('#pdPlats', el).innerHTML = platButtons(m.platforms || [], t.platforms);
    const yt = t.platforms.some((k) => S.platforms[k]?.account === 'channel');
    const chans = (m.channelIds || []).map(channelOf).filter(Boolean);
    const profs = (m.profileIds || []).map(profileOf).filter((p) => p && t.platforms.includes(p.platform));
    let h = '';
    if (yt) h += chans.length
      ? `<div class="f"><span>Canal do YouTube</span><div class="accpick">${chans.map((c) => `<label class="acc ${t.channelId === c.id ? 'on' : ''}"><input type="radio" name="pdCh" value="${c.id}" ${t.channelId === c.id ? 'checked' : ''}><span class="av youtube">${c.thumbnail ? `<img src="${esc(c.thumbnail)}" alt="">` : 'YT'}</span>${esc(c.title)}</label>`).join('')}</div></div>`
      : '<p class="hint" style="margin:0">Nenhum canal do YouTube vinculado a este formato: o vídeo fica pronto para baixar.</p>';
    if (profs.length) h += `<div class="f"><span>Perfis</span><div class="accpick">${profs.map((p) => accChip('pf', p.id, (p.handle || p.name) + (p.connected ? ' ●' : ''), PLAT_IC[p.platform], p.platform, t.profileIds.includes(p.id))).join('')}</div></div>`;
    $('#pdAcc', el).innerHTML = h;
  };
  drawPicks();
  draw();
  setTimeout(() => $('#pdBrief', el).focus(), 60);
  el.addEventListener('change', (e) => {
    if (e.target.name === 'pdCh') { t.channelId = e.target.value; return draw(); }
    const c = e.target.closest('[data-chk="pf"]');
    if (c) { t.profileIds = c.checked ? [...new Set([...t.profileIds, c.value])] : t.profileIds.filter((x) => x !== c.value); c.closest('.acc').classList.toggle('on', c.checked); }
    const mp = e.target.closest('[data-map]');
    if (mp && mp.value) { const ch = S.characters.find((x) => x.name === mp.value); if (ch) { sets.cast.add(ch.id); drawPicks(); } }
  });
  el.addEventListener('keydown', (e) => { if (e.target.id === 'pdBrief' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('[data-run="1"]', el).click(); } });
  el.addEventListener('click', (e) => {
    if (langClick(e, el)) return;
    const pl = e.target.closest('#pdPlats [data-plat]');
    if (pl) {
      const k = pl.dataset.plat;
      if (t.platforms.includes(k)) { if (t.platforms.length > 1) t.platforms = t.platforms.filter((x) => x !== k); } else t.platforms.push(k);
      return draw();
    }
    if (e.target.closest('[data-edit]')) { close(); return formatoEditor(m); }
    const run = e.target.closest('[data-run]');
    if (!run) return;
    const brief = $('#pdBrief', el).value.trim();
    if (!brief) { $('#pdBrief', el).focus(); return toast('Escreva o prompt do vídeo.', true); }
    const link = $('#pdRef', el)?.value.trim() || null;
    if (link && !/^https?:\/\/\S+$/.test(link)) { $('#pdRef', el).focus(); return toast('Cole um link completo, começando com https://', true); }
    const items = $('#pdMulti', el)?.checked
      ? brief.split('\n').map((s) => s.trim()).filter(Boolean).map((b) => ({ brief: b, link }))
      : [{ brief, reference: ref, link }];
    const start = run.dataset.run === '1';
    const characterMap = $$('[data-map]', el).map((s) => ({ from: refChars[+s.dataset.map].name, to: s.value })).filter((x) => x.to);
    const body = { moldeId: m.id, items, start, ...langValue(el), translate: $('#pdTr', el).checked, castIds: [...sets.cast], cenarioIds: [...sets.cen], characterMap, targets: { platforms: t.platforms, channelId: t.platforms.some((k) => S.platforms[k]?.account === 'channel') ? t.channelId : null, profileIds: t.profileIds.filter((id) => t.platforms.includes(profileOf(id)?.platform)) } };
    busy(run, async () => {
      const r = await api('/api/projects', { method: 'POST', body });
      close();
      toast(`${r.length} vídeo(s) ${start ? 'em produção' : 'adicionado(s) à produção'}.`);
      S.upTab = 'producao';
      await refreshProjects();
      go('upload');
    });
  });
}

// =====================================================================
// VOZES: criar (clonar), ouvir e testar
// =====================================================================
const vz = { filter: 'pt', rec: null, blob: null, clones: null, out: {} };
const VZ_READ = 'Oi, tudo bem? Estou gravando a minha voz para usar nos vídeos. Falo com calma, no meu ritmo normal, como se estivesse contando uma história para um amigo. No começo foi difícil, mas hoje eu sei que valeu a pena cada passo.';
const VZ_LANG = { pt: 'Português', en: 'Inglês', es: 'Espanhol', fr: 'Francês', de: 'Alemão', it: 'Italiano' };
const vzLang = (v) => String(v.lang || '').slice(0, 2).toLowerCase() || 'outras';
render.vozes = async () => {
  if (!$('#vzNew')) $('#v-vozes').innerHTML = '<div class="bar"><div class="h1" style="margin:0">Vozes</div></div><p class="soft"><span class="spin"></span> Carregando as vozes…</p>';
  await Promise.all([load.voices(), api('/api/clones').then((r) => { vz.clones = r; }).catch(() => { vz.clones = { available: false, voices: [] }; })]);
  const ready = S.voices.filter((v) => v.provider !== 'clone');
  const langs = [...new Set(ready.map(vzLang))].sort((a, b) => (b === 'pt') - (a === 'pt') || a.localeCompare(b));
  if (!langs.includes(vz.filter)) vz.filter = langs[0];
  const ok = vz.clones.available;
  $('#v-vozes').innerHTML = `
  <div class="bar"><div class="h1" style="margin:0">Vozes <small>${S.voices.length}</small></div></div>
  <div class="vzgrid">
    <form class="box pad" id="vzNew">
      <div class="h2" style="margin:0">Criar uma voz</div>
      ${ok ? `<p class="soft" style="margin:0">Grave ou envie de 10 a 20 segundos de uma pessoa falando sozinha, sem música nem barulho. Use só a sua voz ou a de quem autorizou.</p>
      <label class="f">Nome da voz<input id="vzName" maxlength="60" placeholder="ex.: Carlos narrador"></label>
      <label class="f">Idioma<select id="vzLang"><option value="pt">Português</option><option value="en">Inglês</option><option value="es">Espanhol</option></select></label>
      <div class="vzread"><small>Leia este texto ao gravar</small>${VZ_READ}</div>
      <div class="row vzrow"><button type="button" class="btn" id="vzRec">● Gravar agora</button><button type="button" class="btn" id="vzFile">Enviar um áudio</button></div>
      <div id="vzPick" class="hint"></div>
      <button class="btn pri" id="vzSave" disabled>Criar voz</button>` : '<p class="soft" style="margin:0">O programa que cria vozes (Chatterbox) não está instalado nesta máquina. Na VPS ele já está.</p>'}
    </form>
    <div class="box pad" id="vzMine">
      <div class="h2" style="margin:0">Vozes criadas</div>
      ${vz.clones.voices.length ? vz.clones.voices.map((v) => vzCard('clone:' + v.id, v.name, VZ_LANG[v.lang] || v.lang, v)).join('') : '<p class="soft" style="margin:0">Nenhuma ainda. A voz que você criar aparece aqui e na lista de vozes dos formatos e personagens.</p>'}
      <p class="hint" style="margin:0">A voz criada é mais lenta: cada segundo de fala leva uns 20 segundos para ser gerado. Num vídeo de 1 minuto, conte uns 20 minutos só de voz. As vozes prontas levam segundos.</p>
    </div>
  </div>
  <div class="h3" style="margin:28px 0 10px">Vozes prontas</div>
  <div class="accbar">${langs.map((l) => `<button class="acc ${vz.filter === l ? 'on' : ''}" data-vzlang="${esc(l)}">${esc(VZ_LANG[l] || l)}<small>${ready.filter((v) => vzLang(v) === l).length}</small></button>`).join('')}</div>
  <div class="vzlist">${ready.filter((v) => vzLang(v) === vz.filter).map((v) => { const [nm, ...r] = v.label.split(' — '); return vzCard(v.id, nm.replace(/^[a-z]{2}-[A-Z]{2}-/, '').replace(/(Multilingual)?Neural$/, ''), [v.lang, ...r].filter(Boolean).join(' · ')); }).join('')}</div>`;
  vzPicked();
};
function vzCard(id, name, sub, clone = null) {
  const o = vz.out[id];
  return `<div class="vzcard" data-voice="${esc(id)}"><div class="vzt"><b>${esc(name)}</b><small>${esc(sub || '')}</small></div>
    ${clone ? `<audio controls preload="none" src="/api/clones/${encodeURIComponent(clone.id)}/audio" title="Gravação original"></audio><textarea data-vztext rows="2" aria-label="Texto para testar">${esc(o?.text || 'Olá! Esta é a minha voz falando no Faísca.')}</textarea>` : ''}
    <div class="row vzrow"><button type="button" class="btn sm" data-vzsay ${o?.busy ? 'disabled' : ''}>${o?.busy ? '<span class="spin"></span> Gerando…' : clone ? 'Falar este texto' : '▶ Ouvir'}</button><button type="button" class="btn sm" data-vzuse data-pop="vz">Usar num formato</button>${clone ? `<button type="button" class="btn sm ghost" data-vzdel="${esc(clone.id)}">Apagar</button>` : ''}</div>
    ${o?.url ? `<audio controls src="${esc(o.url)}"></audio>` : ''}</div>`;
}
function vzPicked(msg = '') {
  const el = $('#vzPick');
  if (!el) return;
  if (vz.rec) return;
  el.innerHTML = vz.blob ? `<audio controls src="${URL.createObjectURL(vz.blob)}"></audio>` : esc(msg);
  $('#vzSave').disabled = !vz.blob;
}
async function vzRecord(btn) {
  if (vz.rec) return vz.rec.stop();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch { return toast('Não consegui usar o microfone. Permita o acesso no navegador ou envie um áudio.', true); }
  const rec = new MediaRecorder(stream);
  const parts = [];
  const t0 = Date.now();
  vz.rec = rec;
  vz.blob = null;
  $('#vzSave').disabled = true;
  btn.classList.add('danger');
  const tick = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    btn.textContent = `■ Parar (${s} s)`;
    const el = $('#vzPick');
    if (el) el.textContent = s < 10 ? 'Gravando… fale pelo menos 10 segundos.' : 'Já dá para parar. Aos 20 segundos eu paro sozinho.';
    if (s >= 20 && rec.state === 'recording') rec.stop();
  }, 250);
  rec.ondataavailable = (ev) => parts.push(ev.data);
  rec.onstop = () => {
    clearInterval(tick);
    stream.getTracks().forEach((t) => t.stop());
    vz.rec = null;
    btn.classList.remove('danger');
    btn.textContent = '● Gravar de novo';
    const long = Date.now() - t0 >= 8000;
    if (long) vz.blob = new Blob(parts, { type: rec.mimeType });
    vzPicked(long ? '' : 'Ficou curto: grave pelo menos 10 segundos.');
  };
  rec.start();
}
const vzDraw = (id) => { if (S.view !== 'vozes') return; const c = $$('#v-vozes [data-voice]').find((x) => x.dataset.voice === id); if (!c) return; const cl = id.startsWith('clone:') && vz.clones.voices.find((v) => 'clone:' + v.id === id); const d = document.createElement('div'); d.innerHTML = vzCard(id, $('b', c).textContent, $('small', c).textContent, cl || null); c.replaceWith(d.firstElementChild); };
$('#v-vozes').addEventListener('click', async (e) => {
  const lg = e.target.closest('[data-vzlang]');
  if (lg) { vz.filter = lg.dataset.vzlang; return render.vozes(); }
  if (e.target.id === 'vzRec') return vzRecord(e.target);
  if (e.target.id === 'vzFile') {
    const f = await pickFile('audio/*,video/*');
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast('Arquivo grande demais: envie só um trecho de até 20 segundos.', true);
    vz.blob = f;
    return vzPicked();
  }
  const card = e.target.closest('[data-voice]');
  if (!card) return;
  const id = card.dataset.voice;
  if (e.target.closest('[data-vzsay]')) {
    const text = $('[data-vztext]', card)?.value.trim() || 'Olá! Esta é uma amostra da minha voz. Eu posso narrar o seu próximo vídeo.';
    try {
      const t = await api('/api/voices/speak', { method: 'POST', body: { voice: id, text } });
      vz.out[id] = { busy: true, text };
      vzDraw(id);
      const tick = async () => {
        const cur = await api('/api/tasks/' + t.id).catch((er) => ({ status: 'erro', error: er.message }));
        if (cur.status === 'rodando') return setTimeout(tick, 1000);
        vz.out[id] = cur.status === 'ok' ? { url: cur.result.url, text } : { text };
        vzDraw(id);
        if (cur.status !== 'ok') return toast(cur.error || 'Não consegui gerar a fala.', true);
        if (S.view === 'vozes') $$('#v-vozes [data-voice]').find((x) => x.dataset.voice === id)?.querySelector('audio:last-child')?.play().catch(() => {});
      };
      setTimeout(tick, 800);
    } catch (er) { toast(er.message, true); }
    return;
  }
  const use = e.target.closest('[data-vzuse]');
  if (use) return pickFormato(use, async (m) => { try { await api('/api/moldes/' + m.id, { method: 'PUT', body: { voice: id } }); await load.moldes(); toast(`O formato “${m.name}” agora usa esta voz.`); } catch (er) { toast(er.message, true); } });
  const del = e.target.closest('[data-vzdel]');
  if (del && confirm('Apagar esta voz? Formatos e personagens que usam ela vão precisar de outra.')) return busy(del, async () => { await api('/api/clones/' + encodeURIComponent(del.dataset.vzdel), { method: 'DELETE' }); await render.vozes(); });
});
$('#v-vozes').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#vzName').value.trim();
  if (!name) { $('#vzName').focus(); return toast('Dê um nome para a voz.', true); }
  if (!vz.blob) return toast('Grave ou envie o áudio primeiro.', true);
  busy($('#vzSave'), async () => {
    const audio = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(vz.blob); });
    await api('/api/clones', { method: 'POST', body: { name, audio, lang: $('#vzLang').value } });
    vz.blob = null;
    toast('Voz criada. Ela já aparece nos formatos e personagens.');
    await render.vozes();
  });
});

// =====================================================================
// PERFIS (Instagram, Facebook, TikTok) — conexão de verdade
// =====================================================================
function profileMenu(anchor, p) {
  if (!p) return;
  const pop = popover(anchor, `<div class="sec">${esc(p.handle || p.name)} · ${esc(platName(p.platform))}</div>
    <div class="it mut" style="font-size:12px">${p.connected ? '● Conectado: o Faísca posta neste perfil.' : 'Não conectado: você baixa e posta à mão.'}</div>
    ${p.connected ? '<button class="it" data-pm="disc">Desconectar</button>' : `<button class="it" data-pm="conn">Conectar de verdade</button>`}
    <hr><button class="it" data-pm="del" style="color:var(--down)">Remover perfil</button>`, { align: 'left' });
  pop.onclick = async (ev) => {
    const k = ev.target.closest('[data-pm]')?.dataset.pm;
    if (!k) return;
    closePop();
    try {
      if (k === 'conn') return connectSocial(p.platform);
      if (k === 'disc') { await api(`/api/profiles/${p.id}/disconnect`, { method: 'POST' }); await load.profiles(); return refreshFormatos(); }
      if (k === 'del' && confirm(`Remover o perfil ${p.handle || p.name}? Os formatos deixam de apontar para ele.`)) { await api('/api/profiles/' + p.id, { method: 'DELETE' }); await Promise.all([load.profiles(), load.moldes()]); refreshFormatos(); }
    } catch (e) { toast(e.message, true); }
  };
}
// Abre o login oficial da rede. Quando a rede exige https, pede para colar a URL final.
async function connectSocial(platform, after) {
  const via = platform === 'instagram' ? (S.social?.platforms?.instagram?.configured ? 'instagram' : 'instagram_login') : platform;
  let r;
  try { r = await api('/api/social/connect/' + via, { method: 'POST' }); } catch (e) { toast(e.message, true); return go('config'); }
  const w = window.open(r.url, '_blank');
  if (!r.paste) {
    toast('Faça o login na aba que abriu. Quando terminar, o perfil aparece aqui.');
    const onMsg = async (ev) => { if (ev.data && 'faiscaSocial' in ev.data) { removeEventListener('message', onMsg); await load.profiles(); refreshFormatos(); after?.(); if (ev.data.faiscaSocial) toast('Perfil conectado.'); } };
    addEventListener('message', onMsg);
    return;
  }
  const { el, close } = modal('Terminar a conexão', `<p class="soft" style="margin:0">Depois de autorizar, o navegador vai para <code>${esc(r.redirectUri)}</code> e mostra um erro de página: <b>isso é esperado</b>. Copie o endereço completo da barra e cole aqui.</p><label class="f">URL da barra de endereço<input id="scUrl" placeholder="${esc(r.redirectUri)}?code=..."></label>`, '<button class="btn" data-close>Cancelar</button><button class="btn pri" id="scOk">Conectar</button>');
  $('#scOk', el).onclick = (e) => busy(e.target, async () => { const list = await api('/api/social/paste', { method: 'POST', body: { platform: via, text: $('#scUrl', el).value } }); await load.profiles(); close(); refreshFormatos(); after?.(); toast(`${list.length} perfil(is) conectado(s).`); });
  void w;
}
function profileDialog(cb) {
  const plats = ['instagram', 'facebook', 'tiktok'];
  const { el, close } = modal('Novo perfil', `<p class="soft" style="margin:0"><b>Conectar de verdade</b> abre o login oficial da rede e o Faísca passa a postar nesse perfil. Antes, crie o app de desenvolvedor da Meta / TikTok e cole as chaves em Configurações › Redes sociais (passo a passo no próprio Faísca). Sem conectar, o vídeo sai pronto para você baixar e postar.</p>
    <div class="seg solid" id="pfPlat">${plats.map((k, i) => `<button type="button" data-p="${k}" class="${i === 0 ? 'on' : ''}">${esc(platName(k).replace(' Reels', ''))}</button>`).join('')}</div>
    <div class="cols"><label class="f">Nome<input id="pfName" maxlength="60" placeholder="ex.: Abismo Azul"></label><label class="f">@ do perfil<input id="pfHandle" maxlength="60" placeholder="@abismoazul"></label></div>`,
    '<button class="btn" data-close>Cancelar</button><button class="btn" id="pfOk">Só adicionar (postar à mão)</button><button class="btn pri" id="pfConn">Conectar de verdade</button>');
  let plat = plats[0];
  el.addEventListener('click', (e) => {
    const b = e.target.closest('#pfPlat [data-p]');
    if (b) { plat = b.dataset.p; $$('#pfPlat button', el).forEach((x) => x.classList.toggle('on', x === b)); }
    if (e.target.id === 'pfConn') { close(); connectSocial(plat, () => cb?.(S.profiles[0])); }
    if (e.target.id === 'pfOk') busy(e.target, async () => {
      const p = await api('/api/profiles', { method: 'POST', body: { platform: plat, name: $('#pfName', el).value, handle: $('#pfHandle', el).value } });
      await load.profiles();
      close();
      toast('Perfil adicionado.');
      cb?.(p);
    });
  });
}

// =====================================================================
// PERSONAGENS E CENÁRIOS
// =====================================================================
render.personagens = () => {
  $('#v-personagens').innerHTML = `
  <div class="bar"><div class="h1" style="margin:0">Personagens <small>${S.characters.length}</small></div><div class="sp"></div><button class="btn sm pri" data-act="newchar">+ Personagem</button></div>
  <p class="hint" style="margin:-6px 0 14px">Os principais das suas histórias. Cada um tem silhueta articulada (desenhada pela IA) e voz própria: quando ele fala no roteiro, é com essa voz.</p>
  ${S.characters.length ? `<div class="cgrid">${S.characters.map((c) => `<button class="ccard" data-char="${c.id}">${charSvg(c)}<b>${esc(c.name)}</b><small>${c.voice ? esc(S.voices.find((v) => v.id === c.voice)?.label?.split(' — ')[0] || c.voice.split(':').pop()) : 'voz do narrador'}</small>${c.main ? '<em class="star">★</em>' : ''}</button>`).join('')}</div>` : '<div class="empty"><b>Nenhum personagem ainda</b>Crie aqui ou salve direto da análise de um vídeo de referência.</div>'}
  <div class="bar" style="margin-top:30px"><div class="h1" style="margin:0;font-size:20px">Cenários <small>${S.cenarios.length}</small></div><div class="sp"></div><button class="btn sm" data-act="newcen">+ Cenário</button></div>
  ${S.cenarios.length ? `<div class="sgrid2">${S.cenarios.map((s) => `<button class="scen" data-cen="${s.id}">${cenSvg(s)}<b>${esc(s.name)}</b></button>`).join('')}</div>` : '<div class="empty"><b>Nenhum cenário ainda</b>Descreva um lugar e a IA desenha em camadas, com profundidade para a câmera se mover.</div>'}`;
};
$('#v-personagens').addEventListener('click', (e) => {
  const c = e.target.closest('[data-char]');
  if (c) return characterDialog(charOf(c.dataset.char));
  const s = e.target.closest('[data-cen]');
  if (s) return cenarioDialog(cenOf(s.dataset.cen));
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'newchar') characterDialog(null);
  if (a === 'newcen') cenarioDialog(null);
});

function characterDialog(c, onCreate) {
  const d = c || { name: '', about: '', appearance: '', voice: '', voiceRate: 0, main: true };
  const { el, close } = modal(c ? esc(c.name) : 'Novo personagem', `
    <div class="chead"><div class="cpv">${charSvg(d)}</div><div class="fmain">
      <label class="f">Nome<input id="chName" maxlength="60" value="${esc(d.name)}" placeholder="ex.: Capitão Ravel"></label>
      <label class="f">Quem é <span class="hint">papel, personalidade, jeito de falar</span><textarea id="chAbout" rows="2">${esc(d.about)}</textarea></label>
      <label class="f">Aparência <span class="hint">para a IA desenhar a silhueta</span><textarea id="chLook" rows="2" placeholder="ex.: alto, casaco longo, chapéu de capitão, barba, perna de pau">${esc(d.appearance)}</textarea></label>
    </div></div>
    <div class="cols" style="align-items:end"><label class="f" style="grid-column:span 2">Voz padrão do personagem<select id="chVoice">${voiceOptions(d.voice, 'Mesma voz do narrador')}</select></label><label class="f">Velocidade<input id="chRate" type="number" min="-5" max="5" value="${esc(d.voiceRate ?? 0)}"></label><button type="button" class="btn" id="chTest">▶ Testar</button></div>
    <label class="chk"><input type="checkbox" id="chMain" ${d.main !== false ? 'checked' : ''}> Personagem principal (entra nas histórias por padrão)</label>
    ${c ? '<label class="f">Redesenhar com um pedido (opcional)<input id="chHint" placeholder="ex.: mais magro, capa vermelha, sem chapéu"></label>' : ''}`,
    `${c ? '<button class="btn danger" data-del style="margin-right:auto">Apagar</button><button class="btn" data-redraw>↻ Redesenhar</button>' : ''}<button class="btn" data-close>Cancelar</button><button class="btn pri" data-save>${c ? 'Salvar' : 'Criar e desenhar'}</button>`, { wide: true });
  const body = () => ({ name: $('#chName', el).value.trim(), about: $('#chAbout', el).value, appearance: $('#chLook', el).value, voice: $('#chVoice', el).value, voiceRate: +$('#chRate', el).value || 0, main: $('#chMain', el).checked });
  const after = async () => { await load.characters(); refreshFormatos(); };
  el.addEventListener('click', async (e) => {
    if (e.target.id === 'chTest') return busy(e.target, async () => { const b = await api('/api/voices/test', { method: 'POST', body: { voice: $('#chVoice', el).value || (S.moldes[0]?.voice ?? ''), rate: $('#chRate', el).value, text: `Olá, eu sou ${$('#chName', el).value || 'o personagem'}.` } }); new Audio(URL.createObjectURL(b)).play(); });
    if (e.target.closest('[data-del]') && confirm(`Apagar ${c.name}?`)) { await api('/api/characters/' + c.id, { method: 'DELETE' }); await after(); return close(); }
    if (e.target.closest('[data-redraw]')) return busy(e.target, async () => { await api('/api/characters/' + c.id, { method: 'PUT', body: body() }); const t = await api(`/api/characters/${c.id}/draw`, { method: 'POST', body: { hint: $('#chHint', el).value } }); close(); watchTask(t, after); });
    const sv = e.target.closest('[data-save]');
    if (sv) {
      const b = body();
      if (!b.name) return toast('Dê um nome ao personagem.', true);
      busy(sv, async () => {
        if (c) { await api('/api/characters/' + c.id, { method: 'PUT', body: b }); await after(); close(); return toast('Personagem salvo.'); }
        const r = await api('/api/characters', { method: 'POST', body: b });
        await after();
        close();
        onCreate?.(r);
        watchTask(r.task, after);
      });
    }
  });
}
function cenarioDialog(s, onCreate) {
  const d = s || { name: '', about: '' };
  const { el, close } = modal(s ? esc(s.name) : 'Novo cenário', `
    ${s ? `<div class="cenpv">${cenSvg(s)}</div>` : ''}
    <label class="f">Nome<input id="cnName" maxlength="60" value="${esc(d.name)}" placeholder="ex.: Convés na tempestade"></label>
    <label class="f">O que se vê <span class="hint">lugar, época, luz, clima, objetos</span><textarea id="cnAbout" rows="3" placeholder="ex.: convés de um navio antigo à noite, chuva forte, lanternas balançando, mastros e velas rasgadas, raios no horizonte">${esc(d.about)}</textarea></label>
    ${s ? '<label class="f">Redesenhar com um pedido (opcional)<input id="cnHint" placeholder="ex.: mais escuro, com névoa, lua cheia"></label>' : ''}`,
    `${s ? '<button class="btn danger" data-del style="margin-right:auto">Apagar</button><button class="btn" data-redraw>↻ Redesenhar</button>' : ''}<button class="btn" data-close>Cancelar</button><button class="btn pri" data-save>${s ? 'Salvar' : 'Criar e desenhar'}</button>`, { wide: true });
  const after = async () => { await load.cenarios(); refreshFormatos(); };
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-del]') && confirm(`Apagar ${s.name}?`)) { await api('/api/cenarios/' + s.id, { method: 'DELETE' }); await after(); return close(); }
    if (e.target.closest('[data-redraw]')) return busy(e.target, async () => { await api('/api/cenarios/' + s.id, { method: 'PUT', body: { name: $('#cnName', el).value, about: $('#cnAbout', el).value } }); const t = await api(`/api/cenarios/${s.id}/draw`, { method: 'POST', body: { hint: $('#cnHint', el).value } }); close(); watchTask(t, after); });
    const sv = e.target.closest('[data-save]');
    if (sv) {
      const b = { name: $('#cnName', el).value.trim(), about: $('#cnAbout', el).value };
      if (!b.name) return toast('Dê um nome ao cenário.', true);
      busy(sv, async () => {
        if (s) { await api('/api/cenarios/' + s.id, { method: 'PUT', body: b }); await after(); close(); return toast('Cenário salvo.'); }
        const r = await api('/api/cenarios', { method: 'POST', body: b });
        await after();
        close();
        onCreate?.(r);
        watchTask(r.task, after);
      });
    }
  });
}

// =====================================================================
// UPLOAD: Produção / Fila de Upload / Agendados
// =====================================================================
const inProd = () => S.projects.filter((p) => PROD.includes(p.status));
const inQueue = () => S.projects.filter((p) => (p.status === 'pronto' || p.status === 'enviando') && p.inUploadQueue !== false).sort((a, b) => String(a.scheduledFor).localeCompare(String(b.scheduledFor)));
const outQueue = () => S.projects.filter((p) => p.status === 'pronto' && p.inUploadQueue === false);
const scheduled = () => S.projects.filter((p) => ['agendado', 'publicado'].includes(p.status)).sort((a, b) => String(b.upload?.publishAt || b.upload?.at).localeCompare(String(a.upload?.publishAt || a.upload?.at)));

render.upload = () => {
  const q = S.status.quota || { used: 0, limit: 6, resetInHours: 24 };
  const v = $('#v-upload');
  v.innerHTML = `
  <div class="bar">
    <div class="seg" data-g="up">
      <button data-tab="producao" class="${S.upTab === 'producao' ? 'on' : ''}">Produção<span class="n">${inProd().length}</span></button>
      <button data-tab="fila" class="${S.upTab === 'fila' ? 'on' : ''}">Fila de Upload<span class="n">${inQueue().length}</span></button>
      <button data-tab="agendados" class="${S.upTab === 'agendados' ? 'on' : ''}">Agendados<span class="n">${scheduled().length}</span></button>
    </div>
    ${S.upTab === 'producao' ? '<button class="btn" data-act="add">+ Adicionar vídeo</button><button class="btn" data-act="all">▶ Produzir tudo</button>' : ''}
    ${S.upTab === 'fila' && outQueue().length ? `<button class="btn ghost" data-act="toggleOut">${S.showOut ? 'Ver fila' : `Fora da fila (${outQueue().length})`}</button>` : ''}
    <div class="sp"></div>
    <div class="quota" title="Uploads de hoje pela API do YouTube"><span class="dots">${Array.from({ length: q.limit }, (_, i) => `<i class="${i < q.used ? 'on' : ''}"></i>`).join('')}</span><b>${q.used}/${q.limit}</b> hoje · zera em ${q.resetInHours}h</div>
  </div>
  <div id="upBody"></div>`;
  ({ producao: renderProducao, fila: renderFila, agendados: renderAgendados })[S.upTab]();
  glideAll(v);
};

// Onde o vídeo vai ser postado: o que foi escolhido antes de produzir, ou o padrão do formato.
function targetsOf(p) {
  const m = moldeOf(p.moldeId);
  const t = p.targets || {};
  const platforms = t.platforms?.length ? t.platforms : m?.platforms || [];
  const yt = platforms.some((k) => S.platforms[k]?.account === 'channel');
  const channel = yt ? channelOf(t.channelId || m?.channelIds?.[0]) : null;
  const profiles = (t.profileIds || m?.profileIds || []).map(profileOf).filter((x) => x && platforms.includes(x.platform));
  return { platforms, yt, channel, profiles };
}
const platChips = (platforms) => platforms.map((k) => `<span class="pchip ${k}">${esc(PLAT_IC[k])}</span>`).join('');

// Estimativa do servidor (tempos reais dos vídeos já feitos).
const mins = (s) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
function etaText(p) {
  const e = p.eta;
  if (!e) return '';
  const at = new Date(Date.now() + (e.wait + e.sec) * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const first = e.learned ? '' : ' · 1ª vez neste estilo, pode variar';
  if (p.status === 'rascunho' || p.status === 'erro') return `⏱ leva uns ${mins(e.sec)}${first}`;
  if (p.status === 'na fila') return `⏱ ${e.wait > 30 ? `começa em uns ${mins(e.wait)} · ` : ''}pronto por volta das ${at}${first}`;
  return `⏱ faltam uns ${mins(e.sec)} · pronto por volta das ${at}${e.late ? ' · esta etapa está demorando mais que o normal' : first}`;
}
// Etapa por etapa: o que já foi (tempo real), a atual (quanto falta) e as próximas.
const etaOpen = new Set();
const secs = (s) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : mins(s));
function etaBox(p) {
  const e = p.eta;
  if (!e?.steps?.length) return '';
  const active = ACTIVE.includes(p.status);
  const open = active || etaOpen.has(p.id);
  const row = (s) => `<li class="${s.state}"><i></i><span>${esc(s.name)}</span><b>${s.state === 'feito' ? (s.spent ? `levou ${secs(s.spent)}` : 'pronto') : s.state === 'agora' ? `faltam uns ${secs(s.sec)}` : `uns ${secs(s.sec)}`}</b></li>`;
  return `<div class="etahead"><span>${etaText(p)}</span>${active ? '' : `<button class="link" data-etatoggle>${open ? 'esconder etapas' : 'ver etapa por etapa'}</button>`}</div>${open ? `<ol class="etasteps">${e.steps.map(row).join('')}<li class="total"><i></i><span>${active ? 'Vídeo inteiro' : 'Total deste vídeo'}</span><b>${active ? `${mins(e.spent + e.sec)} no total` : `uns ${mins(e.sec)}`}</b></li></ol>` : ''}`;
}
const PHASE_LBL = { escrita: 'Animação · a IA está escrevendo', conferência: 'Animação · conferindo', gravação: 'Animação · gravando os quadros', junção: 'Animação · juntando imagem e som', opções: 'Criando 3 títulos e 3 thumbs' };
function stageOf(p) {
  if (p.status === 'rascunho') return p.moldeId ? ['Pronto pra começar', null] : ['Escolha um formato', null];
  if (p.status === 'na fila') return ['Esperando a vez...', 0];
  if (p.status === 'erro') return ['Erro', null];
  const lbl = { roteiro: 'Roteiro · escrevendo o texto', imagens: 'Imagens · buscando fundos', narração: 'Narração · gerando a voz', edição: 'Edição · montando as cenas', thumbnail: 'Thumbnail · criando a capa' }[p.status] || p.status;
  if (PHASE_LBL[p.phase]) return [PHASE_LBL[p.phase] + (p.phase === 'escrita' && p.aiChars > 999 ? ` (${Math.round(p.aiChars / 1000)} mil letras)` : ''), p.stageProgress || 0];
  return [lbl, p.stageProgress || 0];
}
function thumbOf(p) {
  if (p.thumb) return `<img src="${p.thumb}?v=${p.thumbAt || p.renderedAt || ''}" alt="">`;
  if (p.reference?.thumbnail) return `<img src="${esc(p.reference.thumbnail)}" alt="">`;
  return esc((p.title || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());
}
// 3 títulos e 3 thumbs no modelo do vídeo de referência: um clique escolhe.
const makingOpts = (p) => [...TASKS.values()].find((t) => t.projectId === p.id && t.status === 'rodando');
function optsHtml(p) {
  const o = p.options;
  const busyT = makingOpts(p);
  const ref = o?.ref;
  return `${o ? `<div class="h3" style="margin:0">Escolha o título ${ref?.title ? `<span class="hint">no modelo de “${esc(ref.title.slice(0, 80))}”</span>` : ''}</div>
    <div class="optt">${o.titles.map((t, i) => `<button type="button" class="${o.title === i && p.title === t ? 'on' : ''}" data-opttitle="${i}"><i></i><span>${esc(t)}</span></button>`).join('')}</div>
    ${o.thumbs.length ? `<div class="h3" style="margin:0">Escolha a thumb</div><div class="optb">${o.thumbs.map((t, i) => `<button type="button" class="${o.thumb === i ? 'on' : ''}" data-optthumb="${i}" title="${esc(t.idea)}"><img src="${esc(t.file)}" alt="Opção ${i + 1}"></button>`).join('')}</div>` : ''}` : '<div class="h3" style="margin:0">3 títulos e 3 thumbs</div>'}
    <div class="optref"><input data-optlink inputmode="url" aria-label="Link do vídeo de referência" placeholder="${ref && !ref.fromFormat ? 'Outro link de referência (opcional)' : 'Link do vídeo de referência'}"><button type="button" class="btn sm" data-optgo ${busyT ? 'disabled' : ''}>${busyT ? '<span class="spin"></span> Criando…' : o ? 'Gerar outras 3' : 'Criar opções'}</button></div>`;
}
async function optsClick(e, p, redraw) {
  const t = e.target.closest('[data-opttitle]'), b = e.target.closest('[data-optthumb]'), g = e.target.closest('[data-optgo]');
  if (t || b) {
    try { Object.assign(p, await api(`/api/projects/${p.id}/options/pick`, { method: 'POST', body: t ? { title: +t.dataset.opttitle } : { thumb: +b.dataset.optthumb } })); } catch (er) { toast(er.message, true); }
    redraw(p);
    return true;
  }
  if (!g) return false;
  const url = g.parentElement.querySelector('[data-optlink]').value.trim();
  try {
    const task = await api(`/api/projects/${p.id}/options`, { method: 'POST', body: { url } });
    watchTask(task, async () => { await load.projects(); const np = S.projects.find((x) => x.id === p.id); if (np) redraw(np); toast('Novas opções prontas.'); });
    redraw(p);
    toast('Criando as opções. Leva uns 5 minutos.');
  } catch (er) { toast(er.message, true); }
  return true;
}
function optsDialog(p) {
  const { el, close } = modal('Título e thumb', `<div class="opts">${optsHtml(p)}</div>`, '<button class="btn" data-own style="margin-right:auto">Enviar minha imagem</button><button class="btn pri" data-close>Pronto</button>', { wide: true });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-own]')) {
      const file = await pickFile('image/*');
      if (!file) return;
      try { await api(`/api/projects/${p.id}/thumb?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file }); toast('Thumbnail trocada.'); close(); refreshProjects(); } catch (er) { toast(er.message, true); }
      return;
    }
    if (e.target.closest('[data-close]')) return refreshProjects();
    await optsClick(e, p, (np) => { p = np; $('.opts', el).innerHTML = optsHtml(np); });
  });
}

// Vídeo novo pronto: o dono assiste e aprova, ou pede ajustes com um prompt.
function approvalCard(p) {
  const m = moldeOf(p.moldeId);
  return `<div class="apcard ${m?.format === '9:16' ? 'vert' : ''}" data-pid="${p.id}">
    <video src="${p.video}?v=${p.renderedAt || ''}" controls playsinline preload="metadata"></video>
    <div class="apside">
      <div class="t">${esc(p.title)}</div>
      <div class="m">${m ? `${esc(m.icon || '')} ${esc(m.name)} · ` : ''}${dur(p.durationSec)}${p.revisions?.length ? ` · ${p.revisions.length} ajuste(s)` : ''}</div>
      <p class="hint" style="margin:0">Assista e confira: movimentos fluidos, troca de câmera, silhueta dos personagens, detalhes das cenas, roteiro e vozes.</p>
      <div class="opts">${optsHtml(p)}</div>
      <textarea data-fb rows="3" placeholder="Quer mudar algo? Escreva o ajuste. ex.: o capitão precisa falar mais bravo, menos cenas no convés, final com reviravolta…"></textarea>
      <div class="row"><button class="btn" data-act="revise">↻ Refazer com este prompt</button><button class="btn pri" data-act="approve">✓ Aprovar</button></div>
      ${p.revisions?.length ? `<div class="mut" style="font-size:12px">Último pedido: “${esc(p.revisions[p.revisions.length - 1].feedback)}”</div>` : ''}
    </div></div>`;
}
// Só mexe na página se o conteúdo mudou.
function setHtml(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }
function renderProducao() {
  const review = S.projects.filter((p) => p.status === 'revisão');
  const list = inProd().filter((p) => p.status !== 'revisão');
  const body = $('#upBody');
  if (!$('#rvBox')) body.innerHTML = '<div id="rvBox"></div><div id="pdBox"></div>';
  // cada vídeo em aprovação é redesenhado só quando ele muda (não corta o vídeo que está tocando)
  const rv = $('#rvBox');
  if (rv.dataset.ids !== review.map((p) => p.id).join()) {
    rv.dataset.ids = review.map((p) => p.id).join();
    rv.innerHTML = review.length ? `<div class="h3" style="margin:0 0 10px">Esperando sua aprovação <small>${review.length}</small></div>${review.map((p) => `<div data-rv="${p.id}"></div>`).join('')}` : '';
  }
  for (const p of review) {
    const slot = $(`[data-rv="${p.id}"]`);
    const key = p.id + p.renderedAt;
    if (slot.dataset.key !== key) { slot.dataset.key = key; slot.innerHTML = approvalCard(p); }
    else { const o = $('.opts', slot); if (!o.contains(document.activeElement)) setHtml(o, optsHtml(p)); $('.t', slot).textContent = p.title; }
  }
  const head = review.length && list.length ? '<div class="h3" style="margin:22px 0 10px">Em produção</div>' : '';
  setHtml($('#pdBox'), (!list.length && review.length) ? '' : head + (list.length ? `<div>${list.map((p) => {
    const m = moldeOf(p.moldeId);
    const [lbl, pct] = stageOf(p);
    const busyNow = ACTIVE.includes(p.status);
    return `<div class="prow" data-pid="${p.id}">
      <div class="th">${thumbOf(p)}</div>
      <div><div class="t">${esc(p.title)}</div><div class="m">${m ? platChips(targetsOf(p).platforms) : ''}${p.brief ? 'prompt próprio' : p.reference ? esc([p.reference.channelTitle, p.reference.views != null ? compact(p.reference.views) : ''].filter(Boolean).join(' · ') || 'com referência') : p.hasManualScript ? 'roteiro próprio' : 'tema livre'}${p.lang ? ` · ${esc(p.lang.language)}` : ''}</div></div>
      <button class="pillbtn moldebtn" data-pop="pcfg" ${busyNow || p.status === 'na fila' ? 'disabled' : ''}><span class="nm">${m ? `${esc(m.icon || '')} ${esc(m.name)}` : 'Escolha um formato'}</span><span class="caret">▾</span></button>
      <div><div class="stage"><span>${lbl}</span>${pct != null && busyNow ? `<span class="pct">${pct}%</span>` : ''}</div>${pct != null ? `<div class="track"><div style="width:${busyNow ? Math.max(3, pct) : 0}%"></div></div>` : ''}${p.error ? `<div class="err">${esc(p.error)}</div>` : ''}</div>
      <div class="acts">${['rascunho', 'erro'].includes(p.status) ? `<button class="play" data-act="start" title="Produzir">${ICON.play}</button>` : busyNow ? '<span class="spin mut"></span>' : ''}${!busyNow ? '<button class="btn xs ghost" data-act="remove">✕ Remover</button>' : ''}</div>
      <div class="etabox" data-eta="${p.id}">${etaBox(p)}</div>
    </div>`;
  }).join('')}</div>` : `<div class="empty"><b>Nada em produção</b>Abra um formato na aba Formatos, escreva o prompt e produza. Ou clique em “+ Adicionar vídeo”.</div>`));
}
function renderFila() {
  const list = S.showOut ? outQueue() : inQueue();
  $('#upBody').innerHTML = list.length ? `<div class="qgrid">${list.map((p) => {
    const m = moldeOf(p.moldeId);
    const tg = targetsOf(p);
    const ch = tg.channel;
    const sl = p.scheduledFor ? slotText(p.scheduledFor) : null;
    const posted = new Set(p.postedTo || []);
    return `<div class="qcard ${m?.format === '9:16' ? 'vert' : ''}" data-pid="${p.id}">
      <div class="inner"><div class="th">${p.thumb ? `<img src="${p.thumb}?v=${p.thumbAt || p.renderedAt || ''}" alt="">` : ''}<span class="dur">${dur(p.durationSec)}</span></div>
      <div class="who"><div class="av">${ch?.thumbnail ? `<img src="${esc(ch.thumbnail)}">` : esc(m?.icon || '🎬')}</div><div><div class="t">${esc(p.title)}</div><div class="m">${platChips(tg.platforms)}${esc(m?.name || 'sem formato')}${tg.yt && !ch ? ' · <span style="color:var(--down)">sem canal vinculado</span>' : ''}</div>
      ${sl ? `<button class="link sched" data-pop="slot">Programado • sai <b>${sl.day} ⌄</b> às <b>${sl.hour} ⌄</b></button>` : ''}</div></div></div>
      ${tg.profiles.length ? `<div class="postto">${tg.profiles.map((x) => {
        const s = p.social?.[x.id];
        if (s?.status === 'postado' || (posted.has(x.id) && !x.connected)) return s?.url ? `<a class="pchip big ${x.platform} done" href="${esc(s.url)}" target="_blank" title="${esc(s.note || 'Postado')}">✓ ${esc(x.handle || x.name)} ↗</a>` : `<button class="pchip big ${x.platform} done" data-posted="${x.id}" title="Marcado como postado">✓ ${esc(x.handle || x.name)}</button>`;
        if (s?.status === 'enviando') return `<span class="pchip big ${x.platform}"><span class="spin"></span> ${esc(x.handle || x.name)} ${s.pct || 0}%</span>`;
        if (x.connected) return `<button class="pchip big ${x.platform}" data-social="${x.id}" title="${esc(s?.error || 'Postar agora neste perfil')}">${s?.status === 'erro' ? '⚠ ' : '▲ '}Postar em ${esc(x.handle || x.name)}</button>`;
        return `<button class="pchip big ${x.platform}" data-posted="${x.id}" title="Perfil não conectado: baixe, poste e clique aqui">${esc(PLAT_IC[x.platform])} ${esc(x.handle || x.name)}</button>`;
      }).join('')}</div>${tg.profiles.map((x) => p.social?.[x.id]?.status === 'erro' ? `<div class="err">${esc(x.handle || x.name)}: ${esc(p.social[x.id].error)}</div>` : p.social?.[x.id]?.note ? `<div class="mut" style="font-size:11.5px">${esc(x.handle || x.name)}: ${esc(p.social[x.id].note)}</div>` : '').join('')}` : ''}
      <div class="tools"><button class="btn xs" data-act="thumb">Título e thumb</button><button class="btn xs" data-act="open">Abrir no Explorer</button><button class="btn xs" data-act="seo">Editar SEO</button><button class="btn xs" data-pop="dl">⤓ Baixar</button></div>
      ${p.error ? `<div class="err">${esc(p.error)}</div>` : ''}
      <div class="foot">${S.showOut ? '<button class="link" data-act="requeue">Voltar pra fila</button>' : '<button class="link" data-act="unqueue">Tirar da fila</button>'}${tg.yt ? `<button class="btn pri" data-act="upload" ${p.status === 'enviando' ? 'disabled' : ''}>${p.status === 'enviando' ? '<span class="spin"></span> Enviando' : 'Upload no YouTube'}</button>` : '<button class="btn pri" data-pop="dl">⤓ Baixar para postar</button>'}</div>
    </div>`;
  }).join('')}</div>` : `<div class="empty"><b>${S.showOut ? 'Nada fora da fila' : 'Fila vazia'}</b>Os vídeos prontos aparecem aqui com o horário de postagem já programado.</div>`;
}
function renderAgendados() {
  const list = scheduled();
  $('#upBody').innerHTML = list.length ? `<div class="qgrid">${list.map((p) => {
    const at = p.upload?.publishAt;
    const sl = at ? slotText(at) : null;
    return `<div class="qcard" data-pid="${p.id}"><div class="th">${p.thumb ? `<img src="${p.thumb}?v=${p.thumbAt || p.renderedAt || ''}" alt="">` : ''}<span class="dur">${dur(p.durationSec)}</span></div>
      <div class="who"><div class="av">${esc(moldeOf(p.moldeId)?.icon || '🎬')}</div><div><div class="t">${esc(p.title)}</div><div class="m">${esc(p.upload?.channelTitle || '')}</div></div></div>
      <div class="foot">${p.status === 'agendado' && sl ? `<span class="badge">Agendado · ${sl.day} às ${sl.hour}</span>` : '<span class="badge ok">Publicado</span>'}<span style="display:flex;gap:6px"><button class="btn sm" data-pop="dl">⤓ Baixar</button><a class="btn sm" href="${esc(p.upload?.url)}" target="_blank">Ver no YouTube ↗</a></span></div></div>`;
  }).join('')}</div>` : '<div class="empty"><b>Nenhum vídeo agendado</b>Depois do upload, os vídeos com horário futuro ficam aqui até serem publicados.</div>';
}

function pcfgPopover(anchor, p) {
  const m = moldeOf(p.moldeId);
  const res = p.resolution || (m?.format === '9:16' ? '1080x1920' : '1920x1080');
  const custom = !['1920x1080', '1080x1920'].includes(res);
  const pop = popover(anchor, `
    <div class="sec">Resolução do vídeo</div>
    <div class="row"><div class="seg solid"><button data-res="1920x1080" class="${res === '1920x1080' ? 'on' : ''}">${ICON.land} 1920x1080</button><button data-res="1080x1920" class="${res === '1080x1920' ? 'on' : ''}">${ICON.port} 1080x1920</button><button data-res="custom" class="${custom ? 'on' : ''}">Customizado</button></div></div>
    <div class="row ${custom ? '' : 'hidden'}" id="customRes"><input class="pill" style="width:140px" placeholder="1280x720" value="${custom ? esc(res) : ''}"><button class="btn xs" data-res-apply>Aplicar</button></div>
    <div class="sec">Fazer thumbnail?</div>
    <div class="row"><div class="seg solid"><button data-thumb="1" class="${p.makeThumb !== false ? 'on' : ''}">Sim</button><button data-thumb="0" class="${p.makeThumb === false ? 'on' : ''}">Não</button></div></div>
    <div class="sec">Formato</div>
    <div class="row">${S.moldes.map((x) => `<button class="pillbtn ${x.id === p.moldeId ? 'on' : ''}" style="height:28px;font-size:12px" data-molde="${x.id}">${esc(x.icon || '')} ${esc(x.name)}</button>`).join('') || '<span class="mut" style="font-size:12px">Crie um formato na aba Formatos.</span>'}</div>
    <div class="sec">Estilo de edição</div>
    <div class="row"><button class="pillbtn ${!p.styleId ? 'on' : ''}" style="height:28px;font-size:12px" data-sty="">Igual ao formato</button></div>
    <div class="row">${S.styles.map((s) => `<button class="pillbtn ${s.id === p.styleId ? 'on' : ''}" style="height:28px;font-size:12px" data-style="${s.id}">${esc(s.name)}</button>`).join('')}</div>`, { wide: true });
  pop.style.width = '420px';
  const put = async (body) => {
    try {
      const np = await api('/api/projects/' + p.id, { method: 'PUT', body });
      Object.assign(p, np);
      closePop();
      renderProducao();
    } catch (e) { toast(e.message, true); }
  };
  pop.onclick = (e) => {
    const r = e.target.closest('[data-res]');
    if (r) { if (r.dataset.res === 'custom') { $('#customRes', pop).classList.remove('hidden'); $('#customRes input', pop).focus(); } else put({ resolution: r.dataset.res }); return; }
    if (e.target.closest('[data-res-apply]')) { const val = $('#customRes input', pop).value.trim().toLowerCase().replace(/\s|×/g, 'x'); if (!/^\d{3,4}x\d{3,4}$/.test(val)) return toast('Use o formato LARGURAxALTURA, ex.: 1280x720', true); return put({ resolution: val }); }
    const t = e.target.closest('[data-thumb]');
    if (t) return put({ makeThumb: t.dataset.thumb === '1' });
    const mo = e.target.closest('[data-molde]');
    if (mo) return put({ moldeId: mo.dataset.molde });
    const st = e.target.closest('[data-sty]');
    if (st) return put({ styleId: null });
    const sc = e.target.closest('[data-style]');
    if (sc) return put({ styleId: sc.dataset.style });
  };
}

$('#v-upload').addEventListener('click', async (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { if (S.upTab === tab.dataset.tab) return; S.upTab = tab.dataset.tab; S.showOut = false; render.upload(); return animateIn($('#upBody')); }
  const so = e.target.closest('[data-social]');
  if (so) {
    const pid = so.closest('[data-pid]')?.dataset.pid;
    return busy(so, async () => {
      await api(`/api/projects/${pid}/social/${so.dataset.social}`, { method: 'POST', body: {} });
      await refreshProjects();
      const poll = async () => { await refreshProjects(); const p = S.projects.find((x) => x.id === pid); if (p?.social?.[so.dataset.social]?.status === 'enviando') setTimeout(poll, 2500); };
      setTimeout(poll, 2500);
    });
  }
  const et = e.target.closest('[data-etatoggle]');
  if (et) { const box = et.closest('[data-eta]'); const id = box.dataset.eta; etaOpen.has(id) ? etaOpen.delete(id) : etaOpen.add(id); return setHtml(box, etaBox(S.projects.find((x) => x.id === id))); }
  const oc = e.target.closest('.opts') && e.target.closest('[data-pid]');
  if (oc && await optsClick(e, S.projects.find((x) => x.id === oc.dataset.pid), (np) => { const i = S.projects.findIndex((x) => x.id === np.id); if (i >= 0) S.projects[i] = np; if (S.view === 'upload' && S.upTab === 'producao') { document.activeElement?.blur(); renderProducao(); } })) return;
  const ap = e.target.closest('[data-act="approve"],[data-act="revise"]');
  if (ap) {
    const card = ap.closest('[data-pid]');
    const pid = card.dataset.pid;
    if (ap.dataset.act === 'approve') return busy(ap, async () => { await api(`/api/projects/${pid}/approve`, { method: 'POST' }); toast('Aprovado. Foi para a Fila de Upload.'); await refreshProjects(); });
    const feedback = $('[data-fb]', card).value.trim();
    if (!feedback) { $('[data-fb]', card).focus(); return toast('Escreva o que quer mudar.', true); }
    return busy(ap, async () => { await api(`/api/projects/${pid}/revise`, { method: 'POST', body: { feedback } }); toast('Refazendo com o seu pedido.'); await refreshProjects(); });
  }
  const pd = e.target.closest('[data-posted]');
  if (pd) {
    const p = S.projects.find((x) => x.id === pd.closest('[data-pid]')?.dataset.pid);
    const set = new Set(p.postedTo || []);
    if (set.has(pd.dataset.posted)) set.delete(pd.dataset.posted); else set.add(pd.dataset.posted);
    try { Object.assign(p, await api('/api/projects/' + p.id, { method: 'PUT', body: { postedTo: [...set] } })); } catch (er) { return toast(er.message, true); }
    return renderFila();
  }
  const el = e.target.closest('[data-act],[data-pop]');
  if (!el) return;
  const act = el.dataset.act || el.dataset.pop;
  const pid = el.closest('[data-pid]')?.dataset.pid;
  const p = S.projects.find((x) => x.id === pid);
  try {
    if (act === 'add') return addVideoDialog();
    if (act === 'all') return busy(el, async () => { const r = await api('/api/projects/start-all', { method: 'POST' }); toast(r.started ? `${r.started} vídeo(s) em produção.${r.missingMolde ? ` ${r.missingMolde} sem formato.` : ''}` : 'Escolha um formato para os vídeos primeiro.', !r.started); await refreshProjects(); });
    if (act === 'toggleOut') { S.showOut = !S.showOut; render.upload(); return animateIn($('#upBody')); }
    if (act === 'pcfg') return pcfgPopover(el, p);
    if (act === 'start') { if (!p.moldeId) return pcfgPopover(el.closest('.prow').querySelector('[data-pop="pcfg"]'), p); await api(`/api/projects/${pid}/${p.status === 'erro' ? 'redo' : 'start'}`, { method: 'POST', body: {} }); return refreshProjects(); }
    if (act === 'remove') { if (!confirm('Remover este vídeo?')) return; await api('/api/projects/' + pid, { method: 'DELETE' }); return refreshProjects(); }
    if (act === 'unqueue' || act === 'requeue') { await api(`/api/projects/${pid}/${act}`, { method: 'POST' }); return refreshProjects(); }
    if (act === 'open') { await api(`/api/projects/${pid}/open`, { method: 'POST' }); return toast('Pasta aberta no Explorer.'); }
    if (act === 'seo') return seoDialog(p);
    if (act === 'dl') {
      const u = (w) => `/api/projects/${pid}/download/${w}`;
      const pop = popover(el, `<div class="sec">Baixar para subir manualmente</div>
        <a class="it" href="${u('video')}" download>🎬 Vídeo (.mp4)<small>${dur(p.durationSec)}</small></a>
        ${p.thumb ? `<a class="it" href="${u('thumb')}" download>🖼️ Thumbnail (.jpg)<small>1280x720</small></a>` : ''}
        <a class="it" href="${u('seo')}" download>📝 Título, descrição e tags (.txt)</a>
        ${p.inUploadQueue ? '<div class="sec">Depois de subir no YouTube Studio</div><button class="it" data-manual>✓ Já subi manualmente · tirar da fila</button>' : ''}`);
      const m = $('[data-manual]', pop);
      if (m) m.onclick = async () => { closePop(); await api(`/api/projects/${pid}/unqueue`, { method: 'POST' }); toast('Tirado da fila.'); refreshProjects(); };
      return;
    }
    if (act === 'thumb') return optsDialog(p);
    if (act === 'upload') return busy(el, async () => { const r = await api(`/api/projects/${pid}/upload`, { method: 'POST', body: {} }); toast('Enviado! ' + r.url + (r.thumbWarning ? ' · ' + r.thumbWarning : '')); await refreshProjects(); });
    if (act === 'slot') {
      const cur = p.scheduledFor ? ymd(new Date(p.scheduledFor)) + 'T' + new Date(p.scheduledFor).toTimeString().slice(0, 5) : '';
      const pop = popover(el, `<div class="sec">Horário de publicação</div><div class="row"><input type="datetime-local" id="slotIn" value="${cur}"><button class="btn xs pri" id="slotOk">Salvar</button></div>`);
      $('#slotOk', pop).onclick = async () => { await api('/api/projects/' + pid, { method: 'PUT', body: { scheduledFor: new Date($('#slotIn', pop).value).toISOString() } }); closePop(); refreshProjects(); };
    }
  } catch (er) { toast(er.message, true); }
});

function addVideoDialog() {
  const { el, close } = modal('Adicionar vídeo', `
    <div class="seg" id="avMode"><button class="on" data-m="topics">Temas (a IA escreve)</button><button data-m="manual">Roteiro próprio</button></div>
    <div id="avTopics"><label class="f">Temas, um por linha (cada linha vira um vídeo)<textarea id="avList" rows="5" placeholder="O navio que desapareceu duas vezes&#10;5 lugares do oceano onde ninguém pode ir"></textarea></label></div>
    <div id="avManual" class="hidden"><label class="f">Título provisório<input id="avTitle"></label><label class="f" style="margin-top:12px">Roteiro (narrado exatamente como está)<textarea id="avScript" rows="8"></textarea></label></div>
    <label class="f">Formato<select id="avMolde"><option value="">Escolher depois</option>${S.moldes.map((m) => `<option value="${m.id}">${esc(m.icon || '')} ${esc(m.name)}</option>`).join('')}</select></label>`,
    '<button class="btn" data-close>Cancelar</button><button class="btn" data-av="0">Adicionar</button><button class="btn pri" data-av="1">Adicionar e produzir</button>');
  let mode = 'topics';
  el.addEventListener('click', (e) => {
    const mb = e.target.closest('#avMode [data-m]');
    if (mb) { mode = mb.dataset.m; $$('#avMode button', el).forEach((b) => b.classList.toggle('on', b === mb)); $('#avTopics', el).classList.toggle('hidden', mode !== 'topics'); $('#avManual', el).classList.toggle('hidden', mode !== 'manual'); }
    const go = e.target.closest('[data-av]');
    if (!go) return;
    const items = mode === 'topics' ? $('#avList', el).value.split('\n').map((t) => t.trim()).filter(Boolean).map((topic) => ({ topic })) : [{ topic: $('#avTitle', el).value.trim(), manualScript: $('#avScript', el).value.trim() }].filter((x) => x.topic && x.manualScript);
    if (!items.length) return toast(mode === 'topics' ? 'Escreva ao menos um tema.' : 'Preencha título e roteiro.', true);
    const moldeId = $('#avMolde', el).value || null;
    if (go.dataset.av === '1' && !moldeId) return toast('Escolha um formato para produzir agora.', true);
    busy(go, async () => { await api('/api/projects', { method: 'POST', body: { items, moldeId, start: go.dataset.av === '1' } }); close(); await refreshProjects(); });
  });
}

function seoDialog(p) {
  const k = p.pkg || {};
  const { el, close } = modal('Editar SEO', `
    <div style="display:grid;grid-template-columns:minmax(260px,380px) 1fr;gap:18px">
      <div><video src="${p.video}?v=${p.renderedAt || ''}" controls preload="metadata" style="width:100%;border-radius:10px;background:#000"></video>${p.thumb ? `<img src="${p.thumb}?v=${p.thumbAt || p.renderedAt || ''}" style="width:100%;border-radius:10px;margin-top:8px">` : ''}
        <div style="display:flex;gap:6px;margin-top:8px"><a class="btn xs" href="${p.video}" download>Baixar vídeo</a>${p.thumb ? `<a class="btn xs" href="${p.thumb}" download>Baixar thumb</a>` : ''}</div></div>
      <form id="seoF" style="display:flex;flex-direction:column;gap:12px">
        <label class="f">Título <span class="hint" id="tc">${(k.title || '').length}/100</span><input name="title" maxlength="100" value="${esc(k.title)}"></label>
        ${k.altTitles?.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${k.altTitles.map((t) => `<button type="button" class="chip" data-alt style="cursor:pointer;height:auto;padding:4px 10px;white-space:normal;text-align:left">${esc(t)}</button>`).join('')}</div>` : ''}
        <label class="f">Descrição<textarea name="description" rows="8">${esc(k.description)}</textarea></label>
        <label class="f">Tags (separadas por vírgula)<input name="tags" value="${esc((k.tags || []).join(', '))}"></label>
        <label class="f">Texto da thumbnail<input name="thumbnailText" value="${esc(k.thumbnailText)}"></label>
      </form>
    </div>
    <details><summary class="soft" style="cursor:pointer">Roteiro (${(k.scenes || []).length} cenas): edite e clique em “Refazer edição”</summary>
      ${(k.scenes || []).map((s, i) => `<div style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px;display:grid;grid-template-columns:200px 1fr;gap:10px"><input data-on="${i}" value="${esc(s.onScreen)}" placeholder="título da cena"><textarea data-n="${i}" rows="2">${esc(s.narration)}</textarea></div>`).join('')}
    </details>`,
    '<button class="btn" data-redo-full style="margin-right:auto">Gerar tudo de novo</button><button class="btn" data-rerender>Refazer edição</button><button class="btn pri" data-save>Salvar</button>', { wide: true });
  const f = $('#seoF', el);
  f.title.oninput = () => ($('#tc', el).textContent = `${f.title.value.length}/100`);
  const body = () => ({ title: f.title.value, description: f.description.value, tags: f.tags.value.split(',').map((t) => t.trim()).filter(Boolean), thumbnailText: f.thumbnailText.value, scenes: $$('[data-n]', el).map((t) => ({ narration: t.value, onScreen: $(`[data-on="${t.dataset.n}"]`, el).value })) });
  el.addEventListener('click', (e) => {
    const alt = e.target.closest('[data-alt]');
    if (alt) { f.title.value = alt.textContent; f.title.oninput(); }
    if (e.target.closest('[data-save]')) busy(e.target, async () => { await api('/api/projects/' + p.id, { method: 'PUT', body: body() }); close(); toast('SEO salvo.'); refreshProjects(); });
    if (e.target.closest('[data-rerender]')) busy(e.target, async () => { await api('/api/projects/' + p.id, { method: 'PUT', body: body() }); await api(`/api/projects/${p.id}/redo`, { method: 'POST', body: {} }); close(); S.upTab = 'producao'; refreshProjects(); });
    if (e.target.closest('[data-redo-full]') && confirm('Gerar roteiro, voz e edição do zero?')) busy(e.target, async () => { await api(`/api/projects/${p.id}/redo`, { method: 'POST', body: { full: true } }); close(); S.upTab = 'producao'; refreshProjects(); });
  });
}

async function refreshProjects() {
  await Promise.all([load.projects(), load.status()]);
  if (S.view === 'upload') render.upload();
}
let lastSig = '';
setInterval(async () => {
  if (document.hidden) return;
  const active = S.projects.some((p) => ACTIVE.includes(p.status) || p.status === 'na fila');
  if (!active && S.view !== 'upload') return;
  if (openPop || $('.modal-bg')) return; // não atrapalha quem está editando
  try { await load.projects(); } catch { return; } // servidor fora do ar por um instante: tenta de novo no próximo ciclo
  const sig = S.projects.map((p) => p.id + p.status + (p.stageProgress || 0) + (p.phase || '') + (p.scheduledFor || '')).join();
  for (const p of S.projects) { const el = $(`[data-eta="${p.id}"]`); if (el) setHtml(el, etaBox(p)); }
  if (sig !== lastSig) {
    lastSig = sig;
    const playing = $$('#rvBox video').some((v) => !v.paused);
    if (S.view === 'upload') { await load.status(); if (S.upTab === 'producao' && $('#rvBox') && (playing || $('#rvBox').contains(document.activeElement))) renderProducao(); else render.upload(); }
  }
}, 2000);

// =====================================================================
// PAINEL
// =====================================================================
async function loadDash(force = false) {
  try {
    S.dash = await api('/api/dashboard' + (force ? '?force=1' : ''));
  } catch (e) { toast(e.message, true); }
  if (S.view !== 'painel') return;
  render.painel();
  if (!force) animateIn($('#v-painel'));
}
function rangeOf(per) {
  const today = ymd(new Date());
  if (per.preset) return [addDays(today, -(per.preset - 1)), today];
  if (per.month) { const [y, m] = per.month.split('-').map(Number); return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))]; }
  return [per.start || addDays(today, -27), per.end || today];
}
const periodLabel = (per) => per.preset ? `Últimos ${per.preset} dias` : per.month ? new Date(per.month + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : 'Período escolhido';
const inRange = (d, [a, b]) => d >= a && d <= b;
const prevRange = ([a, b]) => { const n = (new Date(b) - new Date(a)) / 86400000 + 1; return [addDays(a, -n), addDays(a, -1)]; };
const METRICS = {
  views: { l: 'Visualizações', f: (r) => r.views || 0, fmt: compact },
  minutes: { l: 'Tempo de exibição', f: (r) => (r.minutes || 0) / 60, fmt: (n) => compact(n) + ' h' },
  subs: { l: 'Inscritos', f: (r) => r.subs || 0, fmt: (n) => (n >= 0 ? '+' : '') + nf(n) },
  revenue: { l: 'Receita estimada', f: (r) => r.revenue || 0, fmt: brl },
};
const sumM = (rows, key, rg) => rows.filter((r) => inRange(r.day, rg)).reduce((a, r) => a + METRICS[key].f(r), 0);
function channelSales(c, sales) {
  const ids = new Set(c.products.map((p) => p.kiwifyProductId).filter(Boolean));
  const names = new Set(c.products.map((p) => (p.name || '').toLowerCase()).filter(Boolean));
  return sales.filter((s) => ids.has(s.productId) || names.has((s.productName || '').toLowerCase()));
}
function salesIn(list, rg) { const l = list.filter((s) => inRange(s.date, rg)); return { n: l.length, v: l.reduce((a, s) => a + s.amount, 0) }; }

function chart(rows, key, rg) {
  const days = [];
  for (let d = rg[0]; d <= rg[1]; d = addDays(d, 1)) days.push(d);
  const byDay = Object.fromEntries(rows.map((r) => [r.day, r]));
  const vals = days.map((d) => (byDay[d] ? METRICS[key].f(byDay[d]) : 0));
  const W = 360, H = 150, L = 4, R = 34, T = 8, B = 20;
  const max = Math.max(1, ...vals.map(Math.abs));
  const min = Math.min(0, ...vals);
  const sx = (i) => L + (i * (W - L - R)) / Math.max(1, vals.length - 1);
  const sy = (v) => T + (H - T - B) * (1 - (v - min) / (max - min || 1));
  const pts = vals.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
  const grid = [0, 0.5, 1].map((f) => { const v = min + (max - min) * f; return `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" stroke="var(--line)" stroke-dasharray="2 3"/><text x="${W - R + 4}" y="${sy(v) + 3}">${METRICS[key].fmt(v).replace('R$', '').trim()}</text>`; }).join('');
  const xl = [0, Math.floor(days.length / 2), days.length - 1].map((i) => `<text x="${sx(i)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'}">${new Date(days[i] + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="g${key}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--chart)" stop-opacity=".45"/><stop offset="1" style="stop-color:var(--chart)" stop-opacity="0"/></linearGradient></defs>${grid}<polygon points="${sx(0)},${sy(min)} ${pts} ${sx(vals.length - 1)},${sy(min)}" fill="url(#g${key})"/><polyline points="${pts}" fill="none" style="stroke:var(--chart)" stroke-width="1.6" vector-effect="non-scaling-stroke"/>${xl}</svg>`;
}
const arrow = (cur, prev) => (prev === 0 && cur === 0 ? '' : `<span class="arrow ${cur >= prev ? '' : 'down'}">${cur >= prev ? '▲' : '▼'}</span>`);

render.painel = () => {
  const v = $('#v-painel');
  const d = S.dash;
  if (!d) { v.innerHTML = '<div class="empty"><span class="spin"></span></div>'; return; }
  const today = ymd(new Date());
  const r28 = [addDays(today, -27), today];
  const r7 = [addDays(today, -6), today];
  const tot = (rg) => {
    const ads = d.channels.reduce((a, c) => a + sumM(c.stats?.daily || [], 'revenue', rg), 0);
    const kiw = salesIn(d.sales, rg).v;
    const par = d.ledger.filter((l) => l.type === 'parceria' && inRange(l.date, rg)).reduce((a, l) => a + l.amount, 0);
    const fora = d.ledger.filter((l) => l.type === 'fora' && inRange(l.date, rg)).reduce((a, l) => a + l.amount, 0);
    return { all: ads + kiw + par + fora, ads, kiw, par, fora };
  };
  const t28 = tot(r28), t7 = tot(r7);
  const months = Array.from({ length: 12 }, (_, i) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - i); return ymd(x).slice(0, 7); });
  const per = S.period;
  const rg = rangeOf(per);
  v.innerHTML = `
  <div class="box rev rise" style="display:inline-grid;margin-bottom:20px">
    ${[['Últimos 28 dias', t28], ['Últimos 7 dias', t7]].map(([l, t]) => `<div><div class="l">Receita total · ${l}</div><div class="v">${brl(t.all)}</div><div class="b"><span>AdSense ${brl(t.ads)}</span> · <span>Kiwify ${brl(t.kiw)}</span><br><span>Parcerias ${brl(t.par)}</span> · <span>Por fora ${brl(t.fora)}</span></div></div>`).join('')}
  </div>
  <div class="bar">
    <span class="mut" style="font-size:12px">Período (todos)</span>
    <div class="seg" data-g="per">${[7, 28, 30, 90, 365].map((n) => `<button data-per="${n}" class="${per.preset === n ? 'on' : ''}">${n} dias</button>`).join('')}</div>
    <select class="pill" id="perMonth"><option value="">Mês...</option>${months.map((m) => `<option value="${m}" ${per.month === m ? 'selected' : ''}>${new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</option>`).join('')}</select>
    <input type="date" class="pill" id="perStart" value="${per.start || ''}"><input type="date" class="pill" id="perEnd" value="${per.end || ''}">
    <div class="sp"></div>
    ${d.kiwifyError ? `<span class="err">${esc(d.kiwifyError)}</span>` : ''}
    <button class="btn sm" data-act="refresh">↻ Atualizar</button><button class="btn sm" data-act="connect">+ Conectar canal</button>
  </div>
  ${d.channels.length ? `<div class="dgrid">${d.channels.map((c) => dcard(c, rg, d)).join('')}</div>` : `<div class="empty"><b>Painel completo com todos os seus canais</b>Conecte um canal do YouTube para ver views, inscritos, AdSense, vendas e parcerias.<div style="margin-top:14px"><button class="btn pri" data-act="connect">+ Conectar canal</button></div></div>`}`;
  glideAll(v);
};
function dcard(c, topRange, d) {
  const cp = S.cardPeriod[c.id];
  const rg = cp ? rangeOf({ preset: +cp }) : topRange;
  const prev = prevRange(rg);
  const rows = c.stats?.daily || [];
  const key = S.cardMetric[c.id] || 'views';
  const cur = Object.fromEntries(Object.keys(METRICS).map((k) => [k, sumM(rows, k, rg)]));
  const pre = Object.fromEntries(Object.keys(METRICS).map((k) => [k, sumM(rows, k, prev)]));
  const delta = pre[key] ? Math.round(((cur[key] - pre[key]) / Math.abs(pre[key])) * 100) : null;
  const sales = channelSales(c, d.sales);
  const today = ymd(new Date());
  const st = { total: salesIn(sales, ['0000', '9999']), d30: salesIn(sales, [addDays(today, -29), today]), d7: salesIn(sales, [addDays(today, -6), today]), per: salesIn(sales, rg) };
  const led = (type) => d.ledger.filter((l) => l.channelId === c.id && l.type === type && inRange(l.date, rg));
  const sumL = (l) => l.reduce((a, x) => a + x.amount, 0);
  const url = c.stats?.customUrl ? `https://www.youtube.com/${c.stats.customUrl}` : `https://www.youtube.com/channel/${c.channelId}`;
  return `<div class="box dcard" data-cid="${c.id}">
    <div class="hd"><div class="av">${c.thumbnail ? `<img src="${esc(c.thumbnail)}">` : '📺'}</div><div style="flex:1;min-width:0"><b>${esc(c.title)}</b><small>${nf(c.stats?.subscribers || 0)} inscritos</small></div>
      <a class="btn icon sm" href="${esc(url)}" target="_blank" title="Abrir canal">${ICON.link}</a>
      <select class="pill" data-cper style="height:28px;font-size:12px"><option value="">Igual ao topo</option>${[7, 28, 90, 365].map((n) => `<option value="${n}" ${cp == n ? 'selected' : ''}>${n} dias</option>`).join('')}</select></div>
    <div class="mtabs">${Object.entries(METRICS).map(([k, m]) => `<button data-metric="${k}" class="${k === key ? 'on' : ''}"><div class="l">${m.l}</div><div class="v">${k === 'revenue' && !c.stats?.hasRevenue ? '—' : m.fmt(cur[k])} ${k === 'revenue' && !c.stats?.hasRevenue ? '' : arrow(cur[k], pre[k])}</div></button>`).join('')}</div>
    ${rows.length ? chart(rows, key, rg) : `<div class="empty" style="padding:28px;margin-top:10px">${c.stats?.analyticsError ? esc(c.stats.analyticsError) : 'Sem dados do YouTube Analytics ainda.'}</div>`}
    <div class="cmp">${esc(cp ? `Últimos ${cp} dias` : periodLabel(S.period))}${delta != null ? ` · ${Math.abs(delta)}% ${delta >= 0 ? 'a mais' : 'a menos'} do que no período anterior` : ''}</div>
    <div class="sgrid4">${[['Vendas · total', st.total], ['30 dias', st.d30], ['7 dias', st.d7], ['Período', st.per]].map(([l, x]) => `<div><div class="l">${l}</div><div class="v">${nf(x.n)}</div><div class="s">${brl(x.v)}</div></div>`).join('')}</div>
    <div class="sgrid2"><button data-led="parceria"><div class="l">Parcerias · período</div><div class="v">${brl(sumL(led('parceria')))}</div><div class="s">${led('parceria').length ? `${led('parceria').length} lançamento(s)` : 'Clique para adicionar'}</div></button><button data-led="fora"><div class="l">Vendas por fora · período</div><div class="v">${brl(sumL(led('fora')))}</div><div class="s">${led('fora').length ? `${led('fora').length} lançamento(s)` : 'Clique para adicionar'}</div></button></div>
    <div class="vendas-de">${c.products.length ? `Vendas de: ${c.products.map((p) => esc(p.name || p.kiwifyProductId)).join(', ')}` : 'Vincule um produto no formato deste canal para ver as vendas da Kiwify.'}${!d.kiwify ? ' · <button class="link" data-go="config">configurar Kiwify</button>' : ''}</div>
  </div>`;
}
function ledgerDialog(c, type) {
  const name = type === 'parceria' ? 'Parcerias' : 'Vendas por fora';
  const list = S.dash.ledger.filter((l) => l.channelId === c.id && l.type === type);
  const { el, close } = modal(`${name} · ${esc(c.title)}`, `
    <form id="lf" class="cols" style="align-items:end"><label class="f">Valor (R$)<input name="amount" type="number" step="0.01" required></label><label class="f">Data<input name="date" type="date" value="${ymd(new Date())}"></label><label class="f" style="grid-column:span 2">Nota<input name="note" placeholder="${type === 'parceria' ? 'ex.: publi marca X' : 'ex.: venda pelo direct'}"></label><button class="btn pri">Lançar</button></form>
    <div>${list.map((l) => `<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line)"><b style="width:110px">${brl(l.amount)}</b><span class="mut" style="width:90px">${new Date(l.date + 'T12:00').toLocaleDateString('pt-BR')}</span><span style="flex:1">${esc(l.note)}</span><button class="btn xs ghost" data-ldel="${l.id}">✕</button></div>`).join('') || '<p class="mut">Nenhum lançamento ainda.</p>'}</div>`);
  $('#lf', el).onsubmit = (e) => { e.preventDefault(); busy($('button', e.target), async () => { await api('/api/ledger', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target)), channelId: c.id, type } }); close(); await loadDash(); ledgerDialog(c, type); }); };
  el.addEventListener('click', async (e) => { const d = e.target.closest('[data-ldel]'); if (d) { await api('/api/ledger/' + d.dataset.ldel, { method: 'DELETE' }); close(); await loadDash(); ledgerDialog(c, type); } });
}
async function connectChannel(btn) {
  return busy(btn, async () => {
    const { url } = await api('/api/oauth/start');
    if (['127.0.0.1', 'localhost'].includes(location.hostname)) return window.open(url, 'faisca-oauth', 'width=520,height=720');
    // Fora do PC onde o app roda, o Google devolve para 127.0.0.1 e a página não abre: a pessoa cola o endereço.
    const { el, close } = modal('Conectar canal do YouTube', `
      <p><b>1.</b> Abra o login do Google e escolha o e-mail e o canal certos.</p>
      <p><a class="btn pri" href="${esc(url)}" target="_blank" rel="noopener">Abrir login do Google</a></p>
      <p><b>2.</b> No fim aparece uma página que <b>não abre</b> (127.0.0.1). É normal: copie o endereço dela.</p>
      <p><b>3.</b> Volte aqui e cole:</p>
      <form id="oaf"><label class="f">Endereço da página<input name="url" autocomplete="off" placeholder="http://127.0.0.1:4777/oauth/callback?..." required></label><button class="btn pri">Concluir</button></form>`);
    $('#oaf', el).onsubmit = (e) => {
      e.preventDefault();
      busy($('button', e.target), async () => {
        await api('/api/oauth/finish', { method: 'POST', body: { url: new FormData(e.target).get('url') } });
        close();
        window.postMessage('faisca-oauth', '*');
      });
    };
  });
}
addEventListener('message', async (e) => { if (e.data === 'faisca-oauth') { await load.channels(); await load.status(); toast('Canal conectado.'); if (S.view === 'painel') loadDash(); if (S.view === 'config') render.config(); refreshFormatos(); document.dispatchEvent(new Event('faisca-channels')); } });
$('#v-painel').addEventListener('click', (e) => {
  const per = e.target.closest('[data-per]');
  if (per) { S.period = { preset: +per.dataset.per }; return render.painel(); }
  const met = e.target.closest('[data-metric]');
  const cid = e.target.closest('[data-cid]')?.dataset.cid;
  if (met) { S.cardMetric[cid] = met.dataset.metric; return render.painel(); }
  const led = e.target.closest('[data-led]');
  if (led) return ledgerDialog(S.dash.channels.find((c) => c.id === cid), led.dataset.led);
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'connect') connectChannel(e.target.closest('button'));
  if (a === 'refresh') busy(e.target.closest('button'), async () => { for (const c of S.dash.channels) await api(`/api/channels/${c.id}/refresh`, { method: 'POST' }).catch((er) => toast(`${c.title}: ${er.message}`, true)); await loadDash(true); });
});
$('#v-painel').addEventListener('change', (e) => {
  if (e.target.id === 'perMonth' && e.target.value) { S.period = { month: e.target.value }; render.painel(); }
  if (e.target.id === 'perStart' || e.target.id === 'perEnd') { const s = $('#perStart').value, en = $('#perEnd').value; if (s && en && s <= en) { S.period = { start: s, end: en }; render.painel(); } }
  if (e.target.matches('[data-cper]')) { const cid = e.target.closest('[data-cid]').dataset.cid; S.cardPeriod[cid] = e.target.value || undefined; render.painel(); }
});

// =====================================================================
// CONFIGURAÇÕES
// =====================================================================
render.config = async () => {
  const c = await api('/api/config');
  const s = S.status;
  const inp = (n, label, extra = '') => `<label class="f">${label}<input name="${n}" value="${esc(c[n] || '')}" autocomplete="off" ${extra}></label>`;
  $('#v-config').innerHTML = `<div class="cfg">
  <div class="h1">Configurações <small>v${esc(s.version || '')}</small></div>
  <p class="soft" style="margin-top:-8px">Tudo fica neste computador (pasta <code>data/</code>). O login do YouTube acontece numa janela do Google: o app nunca vê sua senha.</p>
  <form id="cfgF">
    <h3>Canais do YouTube</h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${S.channels.map((ch) => `<span class="chip" style="height:30px;padding:0 6px 0 4px">${ch.thumbnail ? `<img src="${esc(ch.thumbnail)}" style="width:22px;height:22px;border-radius:50%">` : ''}${esc(ch.title)}<button type="button" class="btn xs ghost" data-chdel="${ch.id}">✕</button></span>`).join('') || '<span class="mut">Nenhum canal conectado.</span>'}<button type="button" class="btn sm" data-act="connect">+ Conectar canal</button></div>
    <h3>IA dos roteiros</h3>
    <label class="f">De onde vem a IA<select name="aiProvider">${[['auto', 'Automático: chave da API se houver, senão minha assinatura'], ['max', 'Minha assinatura Claude (Pro/Max) pelo Claude Code'], ['api', 'Só a chave da API da Anthropic']].map(([v, l]) => `<option value="${v}" ${(c.aiProvider || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="mut" style="font-size:12px;margin-top:-4px">Assinatura: ${!s.claudeCode?.installed ? 'Claude Code <b>não instalado</b>. Rode <code>npm install -g @anthropic-ai/claude-code</code>.' : s.claudeCode.loggedIn ? `<span style="color:var(--up)">● conectada</span>${s.claudeCode.subscription ? ` (${esc(s.claudeCode.subscription)})` : ''}. Sem custo por uso; conta no limite do seu plano.` : 'Claude Code instalado, mas <b>sem login</b>. No PowerShell, rode <code>claude auth login</code> e entre com sua conta. <button type="button" class="btn xs" data-act="ccrecheck">Verificar de novo</button>'} ${s.aiVia ? `· IA em uso agora: <b>${s.aiVia === 'max' ? 'assinatura' : 'chave da API'}</b>` : ''}</p>
    <div class="grid2">${inp('anthropicKey', 'Chave da API da Anthropic (opcional com assinatura) · <a href="https://console.anthropic.com/settings/keys" target="_blank">obter</a>')}
      <label class="f">Modelo<select name="model">${[['claude-opus-5-5', 'Claude Opus 5.5 · melhor qualidade'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 · mais barato'], ['claude-haiku-5-5', 'Claude Haiku 5.5 · o mais barato']].map(([v, l]) => `<option value="${v}" ${c.model === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <h3>YouTube</h3>
    <div class="grid2">${inp('youtubeApiKey', 'Chave da YouTube Data API v3 (dados dos links)')}${inp('dailyUploadLimit', 'Uploads por dia (cota da API)', 'type="number" min="1" max="50"')}${inp('googleClientId', 'OAuth Client ID (upload e painel)')}${inp('googleClientSecret', 'OAuth Client Secret')}</div>
    <p class="mut" style="font-size:12px">Google Cloud → Credenciais → ID do cliente OAuth tipo <b>App para computador</b>. Ative YouTube Data API v3 e YouTube Analytics API. Redirect: <code>${esc(s.redirectUri || '')}</code></p>
    <h3 id="redes">Redes sociais · Instagram, Facebook e TikTok</h3>
    <p class="mut" style="font-size:12px;margin-top:-4px">Para o Faísca postar de verdade, crie (uma vez) o app de desenvolvedor da Meta e do TikTok e cole as chaves aqui. <a href="/docs/conectar-redes.md" target="_blank">Passo a passo completo ↗</a>. Depois conecte cada perfil em Formatos › ⋯ no perfil › Conectar de verdade.</p>
    <div class="grid2">${(S.social?.fields || []).map((fl) => fl.boolean ? `<label class="f">${esc(fl.label)}<select name="${fl.key}"><option value="" ${!c[fl.key] ? 'selected' : ''}>Não</option><option value="true" ${c[fl.key] === 'true' ? 'selected' : ''}>Sim</option></select></label>` : inp(fl.key, esc(fl.label) + (fl.optional ? ' <span class="hint">opcional</span>' : ''))).join('')}</div>
    ${S.social ? `<p class="mut" style="font-size:12px">Endereços de retorno para cadastrar nos apps: ${Object.entries(S.social.platforms).filter(([k]) => k !== 'instagram').map(([k, v]) => `<br>${{ facebook: 'Meta (Facebook + Instagram)', instagram_login: 'Instagram (login direto, opcional)', tiktok: 'TikTok (plataforma Desktop)' }[k]}: <code>${esc(v.redirectUri || '')}</code> ${v.configured ? '<span style="color:var(--up)">● chaves ok</span>' : ''}`).join('')}</p>` : ''}
    <h3>Vendas · Kiwify</h3>
    <div class="grid2">${inp('kiwifyClientId', 'Client ID')}${inp('kiwifyClientSecret', 'Client secret')}${inp('kiwifyAccountId', 'Account ID')}</div>
    <p class="mut" style="font-size:12px">Na Kiwify: Apps → API → Criar API Key. Depois informe o ID do produto em cada formato.</p>
    <h3>Fotos de fundo</h3>
    <p class="mut" style="font-size:12px;margin-top:-4px">Os estilos para YouTube com fotos buscam as imagens aqui. Basta uma das duas chaves; com as duas, o Faísca tenta o Pexels primeiro e depois o Pixabay. O Pexels parou de emitir chaves novas em dez/2026.</p>
    <div class="grid2">${inp('pixabayKey', 'Pixabay: fotos grátis · <a href="https://pixabay.com/api/docs/" target="_blank">pegar a chave</a> (entre na conta; a chave aparece em “key”)')}${inp('pexelsKey', 'Pexels: fotos grátis (chaves novas pausadas)')}</div>
    <div class="row" style="margin-top:-4px"><button type="button" class="btn sm" id="cfgPixTest">Testar chave do Pixabay</button><span class="mut" id="cfgPixOut" style="font-size:12px"></span></div>
    <h3>Opcionais</h3>
    <div class="grid2">${inp('elevenlabsKey', 'ElevenLabs: vozes premium')}${inp('openaiKey', 'OpenAI: vozes TTS')}</div>
    <h3>Vozes</h3>
    <p class="mut" style="font-size:12px;margin-top:-4px">Criar, ouvir e apagar vozes agora fica na aba <a href="#vozes">Vozes</a>.</p>
    <h3>VoiceStudio · vozes locais e clonagem</h3>
    <div class="grid2">${inp('voicestudioUrl', 'Endereço do VoiceStudio')}${inp('voicestudioKey', 'Chave da API (só se você ativou uma)')}</div>
    <p class="mut" style="font-size:12px">Com o app VoiceStudio aberto, as vozes e os clones salvos nele aparecem na lista de vozes dos formatos como “VoiceStudio”. Roda no seu PC, sem custo por uso.</p>
    <p class="mut" style="font-size:12px">Vozes neurais grátis: <code>pip install edge-tts</code> e reinicie o app.</p>
    <div style="margin-top:18px"><button class="btn pri">Salvar configurações</button></div>
  </form>
  <div class="h2 rise" id="aparencia">Aparência <span class="mut" style="font-weight:400;font-size:12.5px">cores e degradês do app</span></div>
  <div class="box pad rise" id="appearance"></div></div>`;
  renderAppearance();
  $('#cfgPixTest').onclick = (e) => busy(e.target, async () => {
    const out = $('#cfgPixOut');
    out.textContent = '';
    try {
      const r = await api('/api/config/test-pixabay', { method: 'POST', body: { key: $('#cfgF').pixabayKey.value } });
      out.style.color = 'var(--up)';
      out.textContent = `Funcionou: o Pixabay respondeu (${r.total} fotos de floresta). Agora clique em Salvar configurações.`;
    } catch (err) {
      out.style.color = 'var(--down)';
      out.textContent = err.message;
    }
  });
  $('#cfgF').onsubmit = (e) => { e.preventDefault(); busy($('button.pri', e.target), async () => { await api('/api/config', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Configurações salvas.'); await Promise.all([load.status(), load.voices(), load.social()]); render.config(); }); };
  $('#v-config').onclick = async (e) => {
    const d = e.target.closest('[data-chdel]');
    if (d && confirm('Desconectar este canal?')) { await api('/api/channels/' + d.dataset.chdel, { method: 'DELETE' }); await load.channels(); render.config(); }
    if (e.target.closest('[data-act="connect"]')) connectChannel(e.target.closest('button'));
    if (e.target.closest('[data-act="ccrecheck"]')) { S.status = await api('/api/status?fresh=1'); renderBanners(); render.config(); }
  };
};

// =====================================================================
// APARÊNCIA: todas as cores e degradês editáveis (salvo no app e no navegador)
// =====================================================================
const GRAD0 = { angle: 125, stops: [['#d7e7fb', 0], ['#a8c8f1', 38], ['#c9defa', 70], ['#eef5fe', 100]] };
const THEME_DEF = {
  dark: { bg: '#0b0b0d', glow: ['#6e96d2', 32], panel: '#161619', panel2: '#1d1d21', chip: '#232328', line: ['#ffffff', 7], line2: ['#ffffff', 12], ink: '#f4f4f6', soft: '#b8b8c0', mut: '#8a8a93', gradink: '#0d1420', ac: '#ffffff', acink: '#0b0b0d', blue: '#a9c9f2', link: '#8dbbf5', chart: '#7aa2ff', up: '#5ee08a', down: '#ff5c67', grad: GRAD0 },
  light: { bg: '#eef1f5', glow: ['#6e9bdc', 38], panel: '#ffffff', panel2: '#f5f7fa', chip: '#edf0f4', line: ['#0a1428', 8], line2: ['#0a1428', 14], ink: '#0d0f14', soft: '#444a54', mut: '#6b7079', gradink: '#0d1420', ac: '#0d0f14', acink: '#ffffff', blue: '#a9c9f2', link: '#2f6fd0', chart: '#5b8def', up: '#12a64a', down: '#ff5c67', grad: GRAD0 },
};
const COLOR_GROUPS = [
  ['Fundo e superfícies', [['bg', 'Fundo do app'], ['glow', 'Brilho do topo', 1], ['panel', 'Cards'], ['panel2', 'Áreas dentro dos cards'], ['chip', 'Etiquetas e trilhos'], ['line', 'Bordas', 1], ['line2', 'Bordas em destaque', 1]]],
  ['Texto', [['ink', 'Texto principal'], ['soft', 'Texto secundário'], ['mut', 'Texto apagado'], ['gradink', 'Texto sobre o degradê']]],
  ['Destaques', [['ac', 'Botão principal e aba ativa'], ['acink', 'Texto do botão principal'], ['blue', 'Cor de destaque'], ['link', 'Links e horários'], ['chart', 'Linha do gráfico']]],
  ['Status', [['up', 'Positivo e sucesso'], ['down', 'Negativo e erro']]],
];
const g4 = (a, b, c, d) => ({ angle: 125, stops: [[a, 0], [b, 38], [c, 70], [d, 100]] });
const PRESETS = [
  { name: 'Azul gelo', both: {} },
  { name: 'Lavanda', both: { grad: g4('#efe4ff', '#c9b2f5', '#e3d4ff', '#faf5ff'), gradink: '#1a1030', glow: ['#9a7ae0', 32], blue: '#c7b0f5' }, dark: { link: '#b79cf5', chart: '#a98bff' }, light: { link: '#7a4fd6', chart: '#7a5af0' } },
  { name: 'Menta', both: { grad: g4('#dcfbef', '#9fe6c8', '#c8f5e2', '#f0fff8'), gradink: '#06201a', glow: ['#4fb894', 28], blue: '#9fe6c8' }, dark: { link: '#6fd8ad', chart: '#4fd39b' }, light: { link: '#14946a', chart: '#1aa576' } },
  { name: 'Pôr do sol', both: { grad: { angle: 120, stops: [['#ffe3cf', 0], ['#ffb38a', 35], ['#ff8fa3', 70], ['#ffd9e0', 100]] }, gradink: '#2a0f0a', glow: ['#e0785a', 30], blue: '#ffb38a' }, dark: { link: '#ff9f7a', chart: '#ff8a65' }, light: { link: '#d9542b', chart: '#f06a45' } },
  { name: 'Neon', both: { grad: { angle: 120, stops: [['#7f5cff', 0], ['#c64bff', 50], ['#ff5ca8', 100]] }, gradink: '#ffffff', glow: ['#7f5cff', 40], blue: '#b39cff' }, dark: { bg: '#07070c', panel: '#12121c', panel2: '#191926', chip: '#20202f', link: '#c3a6ff', chart: '#a685ff' }, light: { link: '#6a3ff0', chart: '#7f5cff' } },
  { name: 'Preto e branco', both: { grad: { angle: 125, stops: [['#f2f2f2', 0], ['#cfcfcf', 50], ['#ffffff', 100]] }, gradink: '#0b0b0d', glow: ['#888888', 14], blue: '#d0d0d0' }, dark: { link: '#e0e0e0', chart: '#bdbdbd' }, light: { link: '#333333', chart: '#555555', blue: '#555555' } },
];
let APP = (() => { try { const o = JSON.parse(localStorage.getItem('faisca-appearance')) || {}; return { dark: o.dark || {}, light: o.light || {} }; } catch { return { dark: {}, light: {} }; } })();
const curTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
const effVal = (t, k) => APP[t]?.[k] ?? THEME_DEF[t][k];
const gradCss = (g) => `linear-gradient(${g.angle}deg, ${[...g.stops].sort((a, b) => a[1] - b[1]).map(([c, p]) => `${c} ${p}%`).join(', ')})`;
const cssVal = (k, v) => (k === 'grad' ? gradCss(v) : Array.isArray(v) ? `color-mix(in srgb, ${v[0]} ${v[1]}%, transparent)` : v);
function applyAppearance(save = true) {
  const css = ['dark', 'light'].map((t) => {
    const o = APP[t] || {};
    const decl = Object.keys(o).filter((k) => k in THEME_DEF[t]).map((k) => `--${k}: ${cssVal(k, o[k])};`).join(' ');
    return decl ? `:root[data-theme='${t}'] { ${decl} }` : '';
  }).filter(Boolean).join('\n');
  $('#customTheme').textContent = css;
  localStorage.setItem('faisca-appearance', JSON.stringify(APP));
  localStorage.setItem('faisca-appearance-css', css);
  if (save) { clearTimeout(applyAppearance.t); applyAppearance.t = setTimeout(() => api('/api/config', { method: 'POST', body: { appearance: JSON.stringify(APP) } }).catch(() => {}), 500); }
}
function setVar(t, k, v) {
  APP[t] = APP[t] || {};
  if (JSON.stringify(v) === JSON.stringify(THEME_DEF[t][k])) delete APP[t][k]; else APP[t][k] = v;
  applyAppearance();
}
async function syncAppearance() {
  try {
    const c = await api('/api/config');
    if (c.appearance && c.appearance !== JSON.stringify(APP)) { const o = JSON.parse(c.appearance); APP = { dark: o.dark || {}, light: o.light || {} }; applyAppearance(false); }
    else if (!c.appearance && Object.keys({ ...APP.dark, ...APP.light }).length) applyAppearance();
  } catch {}
}
const isHex = (s) => /^#[0-9a-f]{6}$/i.test(s);

function renderAppearance() {
  const box = $('#appearance');
  if (!box) return;
  const t = curTheme();
  const g = effVal(t, 'grad');
  const changed = Object.keys(APP[t] || {}).length;
  const row = ([k, label, alpha]) => {
    const v = effVal(t, k);
    const [c, a] = alpha ? v : [v];
    const mod = APP[t]?.[k] !== undefined;
    return `<div class="crow ${mod ? 'mod' : ''}" data-k="${k}"><label class="sw" style="--c:${c}"><input type="color" data-color="${k}" value="${c}"></label>
      <div class="cl"><b>${label}</b><input class="hex" data-hex="${k}" value="${c}" maxlength="7" spellcheck="false"></div>
      ${alpha ? `<input type="range" class="rng" data-alpha="${k}" min="0" max="100" value="${a}" title="Intensidade"><span class="pct mono">${a}%</span>` : ''}
      ${mod ? `<button class="btn icon xs ghost" data-reset="${k}" title="Voltar ao padrão">↺</button>` : ''}</div>`;
  };
  box.innerHTML = `
    <div class="ap-top"><div class="seg" data-g="apth"><button data-apth="dark" class="${t === 'dark' ? 'on' : ''}">Tema escuro</button><button data-apth="light" class="${t === 'light' ? 'on' : ''}">Tema claro</button></div>
      <span class="mut" style="font-size:12px">Editando o tema ${t === 'dark' ? 'escuro' : 'claro'}. Tudo muda na hora e fica salvo.${changed ? ` · ${changed} ${changed === 1 ? 'cor alterada' : 'cores alteradas'}` : ''}</span></div>
    <div class="ap-sec">Paletas prontas</div>
    <div class="presets">${PRESETS.map((p, i) => `<button class="preset" data-preset="${i}"><span class="pv" style="background:${gradCss(p.both.grad || GRAD0)}"></span>${esc(p.name)}</button>`).join('')}</div>
    <div class="ap-sec">Degradê de destaque <span class="mut" style="text-transform:none;letter-spacing:0;font-weight:400">· receita do Painel, ícones, barra de progresso, formatos</span></div>
    <div class="gradprev" id="gradPrev"><div><small>Receita total · Últimos 28 dias</small><b>R$ 18.767,57</b></div>
      <div class="stopbar" id="stopBar">${g.stops.map(([c, p], i) => `<span class="knob" style="left:${p}%;background:${c}" data-knob="${i}" title="Arraste para mover"></span>`).join('')}</div></div>
    <div class="stops">${g.stops.map(([c, p], i) => `<div class="stop"><label class="sw" style="--c:${c}"><input type="color" data-stop-c="${i}" value="${c}"></label><input class="hex" data-stop-hex="${i}" value="${c}" maxlength="7" spellcheck="false"><input type="range" class="rng" data-stop-p="${i}" min="0" max="100" value="${p}"><span class="pct mono">${p}%</span>${g.stops.length > 2 ? `<button class="btn icon xs ghost" data-stop-del="${i}" title="Remover cor">✕</button>` : ''}</div>`).join('')}
      <div class="stop"><span class="mut" style="font-size:12px;width:120px">Ângulo</span><input type="range" class="rng" data-angle min="0" max="360" value="${g.angle}"><span class="pct mono">${g.angle}°</span>${g.stops.length < 6 ? '<button class="btn xs" data-stop-add>+ Cor</button>' : ''}${APP[t]?.grad ? '<button class="btn icon xs ghost" data-reset="grad" title="Voltar ao padrão">↺</button>' : ''}</div></div>
    ${COLOR_GROUPS.map(([title, list]) => `<div class="ap-sec">${title}</div><div class="cgrid">${list.map(row).join('')}</div>`).join('')}
    <div class="ap-foot"><button class="btn sm" data-ap="reset">Restaurar tema ${t === 'dark' ? 'escuro' : 'claro'}</button><button class="btn sm ghost" data-ap="resetall">Restaurar tudo</button><div class="sp"></div><button class="btn sm" data-ap="copy">Copiar código das cores</button><button class="btn sm" data-ap="paste">Colar código</button></div>`;
  glideAll(box);
}
const curGrad = () => structuredClone(effVal(curTheme(), 'grad'));
function updGrad(fn, rerender = false) {
  const g = curGrad();
  fn(g);
  setVar(curTheme(), 'grad', g);
  if (rerender) return renderAppearance();
  g.stops.forEach(([c, p], i) => { const k = $(`[data-knob="${i}"]`); if (k) { k.style.left = p + '%'; k.style.background = c; } });
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.closest('#appearance')) return;
  const t = curTheme();
  const rowPct = el.parentElement.querySelector('.pct');
  if (el.dataset.color) {
    const k = el.dataset.color;
    const cur = effVal(t, k);
    setVar(t, k, Array.isArray(cur) ? [el.value, cur[1]] : el.value);
    el.parentElement.style.setProperty('--c', el.value);
    el.closest('.crow').querySelector('.hex').value = el.value;
    el.closest('.crow').classList.add('mod');
  }
  if (el.dataset.alpha) { const k = el.dataset.alpha; setVar(t, k, [effVal(t, k)[0], +el.value]); rowPct.textContent = el.value + '%'; }
  if (el.dataset.stopC) { const i = +el.dataset.stopC; updGrad((g) => { g.stops[i][0] = el.value; }); el.parentElement.style.setProperty('--c', el.value); el.closest('.stop').querySelector('.hex').value = el.value; }
  if (el.dataset.stopP) { const i = +el.dataset.stopP; updGrad((g) => { g.stops[i][1] = +el.value; }); rowPct.textContent = el.value + '%'; }
  if (el.hasAttribute('data-angle')) { updGrad((g) => { g.angle = +el.value; }); rowPct.textContent = el.value + '°'; }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el.closest('#appearance')) return;
  const t = curTheme();
  if (el.dataset.hex !== undefined || el.dataset.stopHex !== undefined) {
    let v = el.value.trim();
    if (!v.startsWith('#')) v = '#' + v;
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map((x) => x + x).join('');
    if (!isHex(v)) { toast('Use o formato #RRGGBB, ex.: #a8c8f1', true); return renderAppearance(); }
    if (el.dataset.hex) { const k = el.dataset.hex; const cur = effVal(t, k); setVar(t, k, Array.isArray(cur) ? [v.toLowerCase(), cur[1]] : v.toLowerCase()); }
    else { const i = +el.dataset.stopHex; updGrad((g) => { g.stops[i][0] = v.toLowerCase(); }); }
    renderAppearance();
  }
  if (el.dataset.color) renderAppearance(); // mostra o botão ↺
});
document.addEventListener('click', async (e) => {
  const box = e.target.closest('#appearance');
  if (!box) return;
  const t = curTheme();
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.apth && b.dataset.apth !== t) return $('#themeBtn').click();
  if (b.dataset.preset) {
    const p = PRESETS[+b.dataset.preset];
    APP = { dark: { ...structuredClone(p.both), ...(p.dark || {}) }, light: { ...structuredClone(p.both), ...(p.light || {}) } };
    applyAppearance(); renderAppearance();
    return toast(`Paleta "${p.name}" aplicada.`);
  }
  if (b.dataset.reset) { delete APP[t][b.dataset.reset]; applyAppearance(); return renderAppearance(); }
  if (b.hasAttribute('data-stop-add')) {
    // nova cor no meio do maior espaço entre duas cores
    return updGrad((g) => {
      g.stops.sort((x, y) => x[1] - y[1]);
      let at = 0;
      for (let i = 1; i < g.stops.length - 1; i++) if (g.stops[i + 1][1] - g.stops[i][1] > g.stops[at + 1][1] - g.stops[at][1]) at = i;
      g.stops.splice(at + 1, 0, [g.stops[at][0], Math.round((g.stops[at][1] + g.stops[at + 1][1]) / 2)]);
    }, true);
  }
  if (b.dataset.stopDel) return updGrad((g) => { g.stops.splice(+b.dataset.stopDel, 1); }, true);
  const a = b.dataset.ap;
  if (a === 'reset') { APP[t] = {}; applyAppearance(); renderAppearance(); return toast('Cores do tema restauradas.'); }
  if (a === 'resetall' && confirm('Voltar todas as cores dos dois temas ao padrão?')) { APP = { dark: {}, light: {} }; applyAppearance(); renderAppearance(); return toast('Todas as cores restauradas.'); }
  if (a === 'copy') { await navigator.clipboard.writeText(JSON.stringify(APP)); return toast('Código das cores copiado. Guarde ou mande pra outro computador.'); }
  if (a === 'paste') {
    const txt = prompt('Cole aqui o código das cores:');
    if (!txt) return;
    try { const o = JSON.parse(txt); if (!o || typeof o !== 'object' || !('dark' in o || 'light' in o)) throw 0; APP = { dark: o.dark || {}, light: o.light || {} }; applyAppearance(); renderAppearance(); toast('Cores aplicadas.'); } catch { toast('Código inválido.', true); }
  }
});
// arrastar as bolinhas do degradê
document.addEventListener('pointerdown', (e) => {
  const k = e.target.closest('[data-knob]');
  if (!k) return;
  e.preventDefault();
  const bar = $('#stopBar');
  const i = +k.dataset.knob;
  k.setPointerCapture(e.pointerId);
  k.classList.add('drag');
  const move = (ev) => {
    const r = bar.getBoundingClientRect();
    const p = Math.round(Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100)));
    updGrad((g) => { g.stops[i][1] = p; });
    const rng = $(`[data-stop-p="${i}"]`);
    if (rng) { rng.value = p; rng.parentElement.querySelector('.pct').textContent = p + '%'; }
  };
  const up = () => { k.classList.remove('drag'); k.removeEventListener('pointermove', move); k.removeEventListener('pointerup', up); };
  k.addEventListener('pointermove', move);
  k.addEventListener('pointerup', up);
});

// ---------- início ----------
(async () => {
  await Promise.all([load.status(), load.moldes(), load.styles(), load.channels(), load.projects(), load.myLinks(), load.profiles(), load.platforms(), load.characters(), load.cenarios(), load.social()]);
  load.voices();
  window.addEventListener('focus', () => load.voices()); // pega vozes novas (ex.: VoiceStudio aberto depois)
  syncAppearance();
  const h = location.hash.slice(1);
  go(h && $('#v-' + h) ? h : 'formatos');
})().catch((e) => toast(e.message, true));
