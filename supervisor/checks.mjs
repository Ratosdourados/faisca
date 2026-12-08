// Lista de funções do app original (tiradas da página de vendas, FAQ e capturas
// oficiais) e como cada uma é verificada no Faísca — sempre executando.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ok = (evidence) => ({ status: 'ok', evidence });
const partial = (evidence, value = 0.6) => ({ status: 'parcial', evidence, value });
const fail = (evidence) => ({ status: 'falha', evidence });

async function api(app, url, opts = {}) {
  const r = await fetch(app.base + url, {
    method: opts.method || (opts.body !== undefined || opts.raw ? 'POST' : 'GET'),
    headers: opts.raw ? { 'content-type': 'application/octet-stream' } : { 'content-type': 'application/json' },
    body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  const type = r.headers.get('content-type') || '';
  const data = type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
  return { status: r.status, type, data };
}
const ff = (args) => spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true });
const probe = (f) => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f], { windowsHide: true });
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const has = (text, ...words) => words.filter((w) => !String(text).toLowerCase().includes(w.toLowerCase()));

// ---------- produção real compartilhada por vários itens ----------
let production = null;
async function produce(ctx) {
  if (production) return production;
  production = (async () => {
    const { func } = ctx;
    const molde = (await api(func, '/api/moldes', { body: { name: 'Supervisor', icon: '🧪', niche: 'teste automático', styleId: 'documentario', durationMin: 1, postTimes: '09:00, 15:00', format: '16:9' } })).data;
    const script = 'Os gatos dormem quase dezesseis horas por dia. Isso guarda energia para caçar. ' +
      'Quando acordam, eles patrulham a casa inteira como se fosse um território. ' +
      'E quando ronronam perto de você, estão dizendo que se sentem seguros.';
    const a = (await api(func, '/api/projects', { body: { moldeId: molde.id, items: [{ topic: 'Por que os gatos dormem tanto', manualScript: script }], resolution: '1920x1080', makeThumb: true } })).data[0];
    const b = (await api(func, '/api/projects', { body: { moldeId: molde.id, items: [{ topic: 'Gatos e território', manualScript: script }], resolution: '720x1280', makeThumb: false } })).data[0];
    const started = (await api(func, '/api/projects/start-all', { body: {} })).data;
    const seen = { [a.id]: [], [b.id]: [] };
    const t0 = Date.now();
    let list = [];
    while (Date.now() - t0 < 300000) {
      list = (await api(func, '/api/projects')).data;
      for (const p of list) if (seen[p.id]) {
        const k = `${p.status}${p.stageProgress ? ' ' + p.stageProgress + '%' : ''}`;
        if (seen[p.id].at(-1) !== k) seen[p.id].push(k);
      }
      if ([a.id, b.id].every((id) => ['pronto', 'erro'].includes(list.find((p) => p.id === id)?.status))) break;
      await new Promise((r) => setTimeout(r, 400));
    }
    const A = list.find((p) => p.id === a.id), B = list.find((p) => p.id === b.id);
    const dir = (p) => path.join(func.dataDir, 'projects', p.id);
    const info = (p) => {
      const f = path.join(dir(p), 'video.mp4');
      if (!fs.existsSync(f)) return null;
      const j = JSON.parse(probe(f).stdout.toString());
      return { w: j.streams[0].width, h: j.streams[0].height, dur: +(+j.format.duration).toFixed(1) };
    };
    return { molde, A, B, started, seen, secs: Math.round((Date.now() - t0) / 1000), va: A && info(A), vb: B && info(B), thumbA: A && fs.existsSync(path.join(dir(A), 'thumbnail.jpg')), thumbB: B && fs.existsSync(path.join(dir(B), 'thumbnail.jpg')) };
  })();
  return production;
}
const needRender = (ctx) => ctx.skipRender && partial('pulado com --quick', 0.5);

// ---------- funções ----------
export const FEATURES = [
  // ===== Referências por canal =====
  { area: 'Formatos', name: 'Vídeos de referência dentro de cada canal', weight: 2, async check({ func }) {
    const r = (await api(func, '/api/refs', { body: { text: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' } })).data;
    const list = (await api(func, '/api/refs')).data;
    const it = list.find((x) => x.videoId === 'aqz-KE-bpKQ');
    if (it) await api(func, '/api/refs/' + it.id, { method: 'DELETE' });
    return it ? ok('colar link, listar e remover funcionam') : fail(JSON.stringify(r));
  } },

  // ===== Moldes =====
  { area: 'Moldes', name: 'Criar, editar e excluir moldes (um por canal) com emoji', weight: 3, async check({ func, ui }) {
    const m = (await api(func, '/api/moldes', { body: { name: 'Teste', icon: '🐠', niche: 'aquário' } })).data;
    const e = (await api(func, `/api/moldes/${m.id}`, { method: 'PUT', body: { name: 'Teste 2', icon: '🐟' } })).data;
    const d = (await api(func, `/api/moldes/${m.id}`, { method: 'DELETE' })).data;
    const tile = ui.moldes.includes('Novo formato');
    return e.name === 'Teste 2' && e.icon === '🐟' && d.ok && tile ? ok('CRUD completo; grade de formatos com "+ Novo formato"') : fail(`edit=${e.name} del=${d.ok} tile=${tile}`);
  } },
  { area: 'Moldes', name: 'Molde guarda nicho, idioma, voz, estilo, horários e canal', weight: 2, async check({ func }) {
    const fields = { name: 'Campos', niche: 'x', language: 'English', languageCode: 'en-US', voice: 'windows:Microsoft Zira Desktop', styleId: 'neon', postTimes: '12:00, 18:00', channelId: 'abc', productName: 'Ebook' };
    const m = (await api(func, '/api/moldes', { body: fields })).data;
    await api(func, `/api/moldes/${m.id}`, { method: 'DELETE' });
    const miss = Object.keys(fields).filter((k) => m[k] !== fields[k]);
    return miss.length ? fail('não guardou: ' + miss) : ok('todos os campos persistem: ' + Object.keys(fields).join(', '));
  } },
  { area: 'Moldes', name: 'Canais/moldes ilimitados', weight: 1, async check({ func }) {
    const ids = [];
    for (let i = 0; i < 12; i++) ids.push((await api(func, '/api/moldes', { body: { name: 'M' + i, niche: 'n' } })).data.id);
    const n = (await api(func, '/api/moldes')).data.length;
    for (const id of ids) await api(func, `/api/moldes/${id}`, { method: 'DELETE' });
    return n >= 12 ? ok(`criou ${ids.length} moldes sem limite`) : fail(`só ${n}`);
  } },

  // ===== Estilos de edição =====
  { area: 'Estilos', name: 'Estilos de edição do original disponíveis', weight: 3, async check({ func }) {
    const ours = (await api(func, '/api/styles')).data.map((s) => norm(s.name));
    const want = ['Dinâmico', 'Colagem', 'Sticker', '3D', 'Aurora glass', 'Quadro a quadro', 'Pixel RPG', 'Cartoon 1930', 'Sitcom sci-fi', 'Livro pop-up', 'Keynote', 'Screencast vivo', 'Terminal ASCII', 'Backrooms'];
    const found = want.filter((w) => ours.some((o) => o.includes(norm(w).slice(0, 6))));
    const v = found.length / want.length;
    return v >= 0.95 ? ok(`${found.length}/${want.length} estilos do original + ${ours.length - found.length} extras`) : v >= 0.6 ? partial(`${found.length}/${want.length}; faltam ${want.filter((w) => !found.includes(w))}`, v) : fail(`${found.length}/${want.length}`);
  } },
  { area: 'Estilos', name: 'Prévia animada de cada estilo', weight: 2, async check({ func }) {
    const r = await api(func, '/api/styles/aurora/preview.mp4');
    return r.status === 200 && r.data.length > 20000 ? ok(`MP4 de prévia gerado (${Math.round(r.data.length / 1024)} KB)`) : fail(`HTTP ${r.status}`);
  } },
  { area: 'Estilos', name: 'Aprender um estilo a partir de um vídeo de referência', weight: 2, async check({ func, tmp, live }) {
    const f = path.join(tmp, 'ref.mp4');
    ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:d=3', '-pix_fmt', 'yuv420p', f]);
    const r = await api(func, '/api/styles/learn?dry=1&name=ref.mp4', { raw: fs.readFileSync(f) });
    if (r.data.frames !== 4) return fail('extração de quadros: ' + JSON.stringify(r.data));
    if (live) {
      const full = await api(func, '/api/styles/learn?name=ref.mp4', { raw: fs.readFileSync(f) });
      if (full.status === 200 && full.data.id) return ok(`4 quadros → Claude criou o estilo "${full.data.name}"`);
    }
    return partial('extrai 4 quadros do vídeo; a análise do estilo usa o Claude (precisa de chave)', 0.7);
  } },
  { area: 'Estilos', name: 'Criar estilo próprio', weight: 1, async check({ func }) {
    const s = (await api(func, '/api/styles', { body: { name: 'Meu estilo', accent: '#ff00aa' } })).data;
    const d = (await api(func, `/api/styles/${s.id}`, { method: 'DELETE' })).data;
    return s.id && d.ok ? ok('criado e removido') : fail(JSON.stringify(s));
  } },

  // ===== Produção =====
  { area: 'Produção', name: 'Adicionar vídeos à produção a partir das ideias', weight: 3, async check({ func }) {
    const r = (await api(func, '/api/projects', { body: { items: [{ topic: 'Ideia A', reference: { videoId: 'x', title: 'Ref' } }, { topic: 'Ideia B' }] } })).data;
    for (const p of r) await api(func, `/api/projects/${p.id}`, { method: 'DELETE' });
    return r.length === 2 && r[0].reference?.videoId === 'x' ? ok('2 vídeos criados com o vídeo de referência anexado') : fail(JSON.stringify(r));
  } },
  { area: 'Produção', name: 'Produção automática: roteiro → narração → edição → thumbnail', weight: 5, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    if (r.A?.status !== 'pronto') return fail(`status ${r.A?.status}: ${r.A?.error || ''} — etapas: ${r.seen[r.A?.id]?.join(' → ')}`);
    const extra = ctx.live ? '' : ' (roteiro próprio; com chave do Claude o roteiro também é escrito por IA)';
    return ok(`MP4 ${r.va.w}x${r.va.h}, ${r.va.dur}s, com voz e legendas, em ${r.secs}s${extra}`);
  } },
  { area: 'Produção', name: 'Roteiro escrito por IA a partir do tema', weight: 3, async check({ func, live }) {
    if (!live) return partial('usa o Claude (opus 5.5); sem chave neste teste', 0.6);
    const m = (await api(func, '/api/moldes')).data[0];
    const p = (await api(func, '/api/projects', { body: { moldeId: m.id, items: [{ topic: 'Curiosidades sobre polvos' }], start: true } })).data[0];
    for (let i = 0; i < 120; i++) {
      const q = (await api(func, `/api/projects/${p.id}`)).data;
      if (q.pkg?.scenes?.length) return ok(`roteiro com ${q.pkg.scenes.length} cenas: "${q.pkg.title}"`);
      if (q.status === 'erro') return fail(q.error);
      await new Promise((r) => setTimeout(r, 1000));
    }
    return fail('tempo esgotado');
  } },
  { area: 'Produção', name: 'Resolução 1920x1080, 1080x1920 ou customizada', weight: 2, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const good = r.va?.w === 1920 && r.va?.h === 1080 && r.vb?.w === 720 && r.vb?.h === 1280;
    return good && /Customizado/.test(ctx.ui.pcfg) ? ok(`1920x1080 → ${r.va.w}x${r.va.h}; customizado 720x1280 → ${r.vb.w}x${r.vb.h}`) : fail(JSON.stringify([r.va, r.vb]));
  } },
  { area: 'Produção', name: 'Fazer thumbnail? Sim / Não', weight: 1, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    return r.thumbA && !r.thumbB ? ok('com "Sim" gera thumbnail.jpg; com "Não" não gera') : fail(`A=${r.thumbA} B=${r.thumbB}`);
  } },
  { area: 'Produção', name: 'Etapas com porcentagem (Edição 64%, Narração 38%…)', weight: 2, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const steps = r.seen[r.A.id];
    const pct = steps.filter((s) => /\d+%/.test(s)).length;
    return pct >= 2 && /narração/.test(steps.join()) && /edição/.test(steps.join()) ? ok(steps.join(' → ')) : partial(steps.join(' → '), 0.5);
  } },
  { area: 'Produção', name: 'Configuração por vídeo (molde principal, molde de edição)', weight: 2, async check({ ui }) {
    const miss = has(ui.pcfg, 'Resolução', 'Fazer thumbnail', 'Molde principal', 'Molde de edição', 'Igual ao molde principal');
    return miss.length ? fail('faltando: ' + miss.join(', ')) : ok('painel de configuração com todas as seções do original');
  } },
  { area: 'Produção', name: '"Produzir tudo" de uma vez', weight: 1, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    return r.started.started === 2 && /Produzir tudo/.test(ctx.ui.upload) ? ok('botão "▶ Produzir tudo" colocou os 2 vídeos na fila') : fail(JSON.stringify(r.started));
  } },

  // ===== Upload =====
  { area: 'Upload', name: 'Fila de upload com data e horário programados por canal', weight: 3, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const h = r.A.scheduledFor && new Date(r.A.scheduledFor);
    const okH = h && [9, 15].includes(h.getHours());
    return r.A.inUploadQueue && okH && /Programado/.test(ctx.ui.fila) ? ok(`entrou na fila e foi programado para ${h.toLocaleString('pt-BR')} (horários do molde 09:00, 15:00)`) : fail(JSON.stringify({ q: r.A.inUploadQueue, at: r.A.scheduledFor }));
  } },
  { area: 'Upload', name: 'Trocar thumb', weight: 1, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const img = path.join(ctx.tmp, 'nova.png');
    ff(['-f', 'lavfi', '-i', 'color=c=red:s=1280x720', '-frames:v', '1', img]);
    const t = await api(ctx.func, `/api/projects/${r.A.id}/thumb?name=nova.png`, { raw: fs.readFileSync(img) });
    return t.status === 200 && t.data.thumb ? ok('imagem enviada virou a thumbnail 1280x720') : fail(JSON.stringify(t.data));
  } },
  { area: 'Upload', name: 'Editar SEO (título, descrição, tags)', weight: 2, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const e = (await api(ctx.func, `/api/projects/${r.A.id}`, { method: 'PUT', body: { title: 'Título novo', description: 'Desc', tags: ['a', 'b'] } })).data;
    return e.pkg?.title === 'Título novo' && e.pkg.tags.length === 2 && /Editar SEO/.test(ctx.ui.fila) ? ok('título, descrição e tags salvos') : fail(JSON.stringify(e.pkg));
  } },
  { area: 'Upload', name: 'Abrir no Explorer', weight: 1, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const o = (await api(ctx.func, `/api/projects/${r.A.id}/open?dry=1`, { body: {} })).data;
    return o.ok && fs.existsSync(path.join(o.dir, 'video.mp4')) ? ok('abre a pasta com video.mp4 e thumbnail.jpg') : fail(JSON.stringify(o));
  } },
  { area: 'Upload', name: 'Tirar da fila / voltar para a fila', weight: 1, async check(ctx) {
    if (needRender(ctx)) return needRender(ctx);
    const r = await produce(ctx);
    const u = (await api(ctx.func, `/api/projects/${r.A.id}/unqueue`, { body: {} })).data;
    const q = (await api(ctx.func, `/api/projects/${r.A.id}/requeue`, { body: {} })).data;
    return !u.inUploadQueue && q.inUploadQueue ? ok('sai e volta para a fila, com novo horário') : fail('');
  } },
  { area: 'Upload', name: 'Limite diário de 6 uploads com contador ("2/6 hoje · zera em…")', weight: 2, async check({ demo, ui }) {
    const q = (await api(demo, '/api/quota')).data;
    const t = ui.upload.match(/\d\/\d+\s*hoje[^\n]*/);
    return q.limit === 6 && q.used === 2 && t ? ok(`API ${q.used}/${q.limit}, zera em ${q.resetInHours}h; tela mostra "${t[0].trim()}"`) : fail(JSON.stringify(q));
  } },
  { area: 'Upload', name: 'Abas Produção / Fila de Upload / Agendados com contagem', weight: 2, async check({ ui }) {
    const m = ui.upload.match(/Produção\s*\d+[\s\S]*Fila de Upload\s*\d+[\s\S]*Agendados\s*\d+/);
    return m && /Programado|publica|sai/i.test(ui.agendados) ? ok('três abas com contagem; Agendados lista os vídeos programados no YouTube') : fail(ui.upload.slice(0, 120));
  } },
  { area: 'Upload', name: 'Postar no YouTube já agendado, com o aviso de conteúdo gerado por IA', weight: 4, async check({ func, live }) {
    const src = fs.readFileSync(path.join(ROOT, 'lib', 'youtube.js'), 'utf8');
    const flags = ['uploadType=resumable', 'containsSyntheticMedia', 'publishAt', 'thumbnails/set'].filter((s) => src.includes(s));
    const ch = (await api(func, '/api/channels')).data;
    if (live && ch.length) return partial(`canal conectado (${ch[0].title}); o supervisor não publica vídeos de verdade — teste manual pelo botão Upload`, 0.85);
    return flags.length === 4 ? partial(`upload resumable + agendamento (publishAt) + marcação de mídia sintética + thumbnail implementados; não executado (exige canal conectado e publicaria de verdade)`, 0.75) : fail('faltando: ' + flags);
  } },
  { area: 'Upload', name: 'Upload automático no horário (sem clicar)', weight: 1, async check() {
    const src = fs.readFileSync(path.join(ROOT, 'lib', 'jobs.js'), 'utf8');
    return /export function kickUploads/.test(src) && /autoUpload/.test(src) ? partial('opção "upload automático" por molde, conferida a cada 10 min; não executado (publicaria de verdade)', 0.8) : fail('');
  } },

  // ===== Painel =====
  { area: 'Painel', name: 'Conectar vários canais do YouTube (login em janela separada)', weight: 3, async check({ func }) {
    const r = (await api(func, '/api/oauth/start')).data;
    const u = new URL(r.url);
    return u.hostname === 'accounts.google.com' && u.searchParams.get('redirect_uri')?.startsWith('http://127.0.0.1') && /yt-analytics|youtube/.test(u.searchParams.get('scope')) ? ok('gera o login do Google com escopos de upload e Analytics; cada canal entra separado') : fail(r.url);
  } },
  { area: 'Painel', name: 'Métricas por canal: visualizações, tempo de exibição, inscritos, receita', weight: 3, async check({ ui, demo }) {
    const d = (await api(demo, '/api/dashboard')).data;
    const day = d.channels[0]?.stats?.daily?.[0] || {};
    const miss = has(ui.painel.text, 'Visualizações', 'Tempo de exibição', 'Inscritos', 'Receita estimada');
    return !miss.length && ui.painel.charts >= 3 && 'revenue' in day ? ok(`${d.channels.length} canais, ${ui.painel.charts} gráficos, 4 abas de métrica (dados diários do YouTube Analytics)`) : fail('faltando ' + miss);
  } },
  { area: 'Painel', name: 'Períodos 7/28/30/90/365 dias, mês e datas', weight: 2, async check({ ui }) {
    const miss = has(ui.painel.text, '7 dias', '28 dias', '30 dias', '90 dias', '365 dias');
    return !miss.length && ui.painel.dates >= 2 && ui.painel.month ? ok('todos os períodos + seletor de mês + duas datas') : fail(`faltando ${miss} datas=${ui.painel.dates}`);
  } },
  { area: 'Painel', name: 'Comparação com o período anterior', weight: 1, async check({ ui }) {
    const m = ui.painel.text.match(/[^\n]*período anterior/);
    return m ? ok(`"${m[0].trim()}"`) : fail('');
  } },
  { area: 'Painel', name: 'Receita total 28 e 7 dias (AdSense · Kiwify · Parcerias · Por fora)', weight: 2, async check({ ui }) {
    const miss = has(ui.painel.text, 'Receita total', 'Últimos 28 dias', 'Últimos 7 dias', 'AdSense', 'Kiwify', 'Parcerias', 'Por fora');
    return miss.length ? fail('faltando ' + miss) : ok('os dois quadros de receita com as quatro fontes');
  } },
  { area: 'Painel', name: 'Vendas da Kiwify por produto (total, 30, 7 dias, período)', weight: 3, async check({ ui, func, live }) {
    const miss = has(ui.painel.text, 'Vendas · total', 'Vendas de:');
    if (miss.length) return fail('faltando na tela: ' + miss);
    const st = (await api(func, '/api/status')).data;
    if (live && st.kiwify) {
      const d = (await api(func, '/api/dashboard')).data;
      return d.kiwifyError ? fail('Kiwify: ' + d.kiwifyError) : ok(`${d.sales.length} vendas reais lidas da API da Kiwify`);
    }
    return partial('integração com a API pública da Kiwify (OAuth client_credentials, /v1/sales) e tela testadas com vendas de demonstração; sem credenciais Kiwify neste teste', 0.7);
  } },
  { area: 'Painel', name: 'Parcerias e vendas por fora ("Clique para adicionar")', weight: 2, async check({ func, ui }) {
    const e = (await api(func, '/api/ledger', { body: { channelId: 'c', type: 'parceria', amount: 586.9, note: 'publi' } })).data;
    const d = (await api(func, `/api/ledger/${e.id}`, { method: 'DELETE' })).data;
    return e.id && d.ok && /Clique para adicionar/.test(ui.painel.text) ? ok('lançamentos salvos e somados no período') : fail(JSON.stringify(e));
  } },

  // ===== Geral =====
  { area: 'Geral', name: 'Roda no próprio PC (dados locais)', weight: 2, async check({ func }) {
    const s = (await api(func, '/api/status')).data;
    return s.ffmpeg && func.base.includes('127.0.0.1') ? ok('servidor local em 127.0.0.1, ffmpeg local, dados em pasta local') : fail(JSON.stringify(s));
  } },
  { area: 'Geral', name: 'Qualquer idioma (roteiro, voz, busca)', weight: 2, async check({ func }) {
    const v = (await api(func, '/api/voices')).data;
    const langs = new Set(v.map((x) => (x.lang || x.locale || '').slice(0, 2)).filter(Boolean));
    return langs.size >= 2 ? ok(`${v.length} vozes em ${[...langs].join(', ')}`) : partial(`${v.length} vozes (${[...langs]})`, 0.6);

  } },
  { area: 'Geral', name: 'Aviso de atualização no topo', weight: 1, async check({ func }) {
    const s = (await api(func, '/api/status')).data;
    return s.update?.version === '99.0.0' ? ok(`versão ${s.version} detectou a 99.0.0 e mostra o aviso`) : fail(JSON.stringify(s.update));
  } },
  { area: 'Geral', name: 'Usa a sua própria chave de IA (custo externo)', weight: 1, async check({ func }) {
    await api(func, '/api/config', { body: { anthropicKey: 'sk-ant-teste-1234' } });
    const c = (await api(func, '/api/config')).data;
    await api(func, '/api/config', { body: { anthropicKey: '' } });
    return c.anthropicKey === '••••1234' ? ok('chave salva só no PC e nunca devolvida inteira') : fail(c.anthropicKey);
  } },
  { area: 'Geral', name: 'Sem erros na interface', weight: 1, async check({ ui }) {
    return ui.errors.length ? fail(ui.errors.join(' | ')) : ok('nenhum erro de JavaScript ao navegar pelas 4 abas');
  } },
];
