// Conexão de verdade com Instagram, Facebook e TikTok (lib/social.js) e
// postagem dos vídeos prontos nesses perfis.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as store from './store.js';
import * as social from './social.js';

const LABEL = { facebook: 'Facebook', instagram: 'Instagram', instagram_login: 'Instagram', tiktok: 'TikTok' };
export const publicProfile = ({ auth, ...p }) => ({ ...p, connected: !!auth, authPlatform: auth ? p.authPlatform || p.platform : null });

// Guarda as contas devolvidas pelo login (atualiza se já existirem).
function saveAccounts(accounts, via) {
  const db = store.getDb();
  const out = [];
  for (const a of accounts) {
    const platform = a.platform === 'instagram_login' ? 'instagram' : a.platform;
    const key = (x) => `${x.platform}|${(x.handle || x.name || '').toLowerCase()}`;
    let p = db.profiles.find((x) => key(x) === key({ platform, handle: a.handle, name: a.name }));
    if (p) Object.assign(p, { name: a.name || p.name, handle: a.handle || p.handle, avatar: a.avatar || p.avatar, auth: a.auth, authPlatform: via, connectedAt: new Date().toISOString() });
    else p = store.insert('profiles', { platform, name: a.name || a.handle, handle: a.handle || '', avatar: a.avatar || null, auth: a.auth, authPlatform: via, connectedAt: new Date().toISOString() });
    out.push(publicProfile(p));
  }
  store.save();
  return out;
}

const page = (ok, msg) => `<!doctype html><meta charset="utf-8"><title>faísca</title><body style="font-family:system-ui;background:#0a0a0a;color:#eee;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;max-width:520px"><h2>${ok ? '✅ Conectado' : '⚠️ Não deu certo'}</h2><p>${msg}</p><p style="opacity:.6">Pode fechar esta aba.</p></div><script>try{window.opener&&window.opener.postMessage({faiscaSocial:${ok}},'*')}catch(e){}${ok ? 'setTimeout(()=>window.close(),1500)' : ''}</script>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const publishing = new Set();

export function register(app, { port, jobsSet }) {
  const origin = `http://127.0.0.1:${port}`;

  app.get('/api/social/status', (req, res) => {
    res.json({
      fields: social.CONFIG_FIELDS,
      platforms: Object.fromEntries(['facebook', 'instagram', 'instagram_login', 'tiktok'].map((p) => {
        let r = {};
        try { r = social.redirectFor(p, origin); } catch {}
        return [p, { configured: social.configured(p), ...r }];
      })),
    });
  });

  // Começa o login: devolve a URL para abrir numa aba nova.
  app.post('/api/social/connect/:platform', (req, res) => {
    const platform = req.params.platform;
    if (!LABEL[platform]) return res.status(400).json({ error: 'Plataforma desconhecida.' });
    if (!social.configured(platform)) return res.status(400).json({ error: `Configure primeiro o app de desenvolvedor do ${LABEL[platform]} em Configurações › Redes sociais (passo a passo em docs/conectar-redes.md).` });
    const { redirectUri, paste } = social.redirectFor(platform, origin);
    const state = crypto.randomBytes(12).toString('hex');
    res.json({ url: social.authUrl(platform, { state, redirectUri }), paste, redirectUri });
  });

  // Volta do login (Meta → /meta, TikTok → /tiktok).
  app.get(`${social.CALLBACK_PATH}/:platform`, async (req, res) => {
    if (req.query.error) return res.type('html').send(page(false, esc(req.query.error_description || req.query.error_reason || req.query.error)));
    try {
      const accounts = await social.handleCallback(req.params.platform, { code: req.query.code, state: req.query.state });
      if (!accounts.length) return res.type('html').send(page(false, 'O login funcionou, mas nenhuma conta publicável foi liberada. Confira se marcou as Páginas/contas e as permissões de publicação.'));
      const saved = saveAccounts(accounts, req.params.platform);
      res.type('html').send(page(true, saved.map((p) => `${LABEL[p.platform]}: ${esc(p.handle || p.name)}`).join('<br>')));
    } catch (e) {
      res.type('html').send(page(false, esc(e.message)));
    }
  });

  // Quando a plataforma exige https: a pessoa cola aqui a URL em que o login parou.
  app.post('/api/social/paste', async (req, res) => {
    const { platform, text } = req.body || {};
    if (!LABEL[platform] || !text) return res.status(400).json({ error: 'Cole a URL completa da barra de endereço.' });
    const accounts = await social.handleCallback(platform, { code: String(text).trim() });
    if (!accounts.length) return res.status(400).json({ error: 'Nenhuma conta publicável foi liberada nesse login.' });
    res.json(saveAccounts(accounts, platform));
  });

  app.post('/api/profiles/:id/disconnect', (req, res) => {
    const p = store.get('profiles', req.params.id);
    if (!p) return res.status(404).json({ error: 'Perfil não encontrado.' });
    delete p.auth;
    store.save();
    res.json(publicProfile(p));
  });

  // Postar um vídeo pronto num perfil conectado (roda em segundo plano; a tela acompanha pelo projeto).
  app.post('/api/projects/:id/social/:profileId', (req, res) => {
    const p = store.get('projects', req.params.id);
    const prof = store.get('profiles', req.params.profileId);
    if (!p || !prof) return res.status(404).json({ error: 'Vídeo ou perfil não encontrado.' });
    if (!['pronto', 'agendado', 'publicado'].includes(p.status) || !p.video) return res.status(400).json({ error: 'Aprove o vídeo antes de postar.' });
    if (!prof.auth) return res.status(400).json({ error: `O perfil ${prof.handle || prof.name} não está conectado. Conecte em Formatos › perfis.` });
    const key = `${p.id}|${prof.id}`;
    if (publishing.has(key)) return res.status(409).json({ error: 'Já está postando neste perfil.' });
    publishing.add(key);
    const st = (patch) => { p.social = { ...(p.social || {}), [prof.id]: { ...(p.social?.[prof.id] || {}), ...patch, at: new Date().toISOString() } }; store.save(); };
    st({ status: 'enviando', pct: 0, error: null });
    const dir = path.join(store.PROJECTS_DIR, p.id);
    const tags = (p.pkg?.tags || []).slice(0, 5).map((t) => '#' + String(t).replace(/[^\p{L}\p{N}]/gu, '')).filter((t) => t.length > 1).join(' ');
    (async () => {
      try {
        const r = await social.publish(prof, {
          file: path.join(dir, 'video.mp4'),
          coverFile: fs.existsSync(path.join(dir, 'thumbnail.jpg')) ? path.join(dir, 'thumbnail.jpg') : null,
          title: p.pkg?.title || p.title,
          caption: [p.pkg?.title, (p.pkg?.description || '').slice(0, 1800), /#/.test(p.pkg?.description || '') ? '' : tags].filter(Boolean).join('\n\n'),
          privacy: req.body?.privacy || 'public',
          onProgress: (pct, message) => st({ pct: Math.round(pct), message }),
        });
        if (r.auth) { prof.auth = r.auth; store.save(); }
        st({ status: 'postado', pct: 100, url: r.url, note: r.note || null, message: null });
        p.postedTo = [...new Set([...(p.postedTo || []), prof.id])];
        store.save();
        jobsSet?.(p, `Postado em ${prof.handle || prof.name}: ${r.url}${r.note ? ' — ' + r.note : ''}`);
      } catch (e) {
        st({ status: 'erro', error: e.message });
      } finally {
        publishing.delete(key);
      }
    })();
    res.json({ ok: true });
  });
}
