// Armazenamento local em JSON (tudo fica no seu PC, na pasta data/).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = process.env.FAISCA_DATA_DIR ? path.resolve(process.env.FAISCA_DATA_DIR) : path.join(ROOT, 'data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

for (const d of [DATA_DIR, PROJECTS_DIR, UPLOADS_DIR]) fs.mkdirSync(d, { recursive: true });

const EMPTY = {
  config: {
    anthropicKey: '',
    model: 'claude-opus-5-5',
    aiProvider: 'auto',
    youtubeApiKey: '',
    googleClientId: '',
    googleClientSecret: '',
    pexelsKey: '',
    pixabayKey: '',
    elevenlabsKey: '',
    openaiKey: '',
    voicestudioUrl: 'http://127.0.0.1:3900',
    voicestudioKey: '',
    kiwifyClientId: '',
    kiwifyClientSecret: '',
    kiwifyAccountId: '',
    metaAppId: '',
    metaAppSecret: '',
    tiktokClientKey: '',
    tiktokClientSecret: '',
    metaConfigId: '',
    metaRedirectUri: '',
    instagramAppId: '',
    instagramAppSecret: '',
    instagramRedirectUri: '',
    tiktokAudited: '',
    dailyUploadLimit: '6',
    appearance: '',
  },
  moldes: [],
  customStyles: [],
  savedIdeas: [],
  myLinks: [], // vídeos de referência (cada um ligado a um canal)
  profiles: [], // perfis de Instagram, Facebook e TikTok
  characters: [], // personagens salvos (com voz e desenho articulado)
  cenarios: [], // cenários salvos (desenho em camadas)
  projects: [],
  channels: [],
  snapshots: [],
  ledger: [],
  uploadsLog: [],
  timings: [], // tempo real de cada etapa dos vídeos feitos (estimativas)
};

let db;
function load() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    db = structuredClone(EMPTY);
  }
  for (const k of Object.keys(EMPTY)) if (db[k] === undefined) db[k] = structuredClone(EMPTY[k]);
  db.config = { ...EMPTY.config, ...db.config };
  delete db.hunts; // a função Caçadas saiu do app
  // Dez/2026: os estilos de edição antigos foram apagados; formatos novos aprendem o estilo com vídeos de referência.
  if (!db.stylesReset) { db.customStyles = []; db.stylesReset = true; }
  return db;
}

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 50);
}
export function flush() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(load(), null, 2));
  fs.renameSync(tmp, DB_FILE);
}

export const getDb = load;
export const uid = () => crypto.randomBytes(6).toString('hex');

export function list(coll) {
  return load()[coll];
}
export function get(coll, id) {
  return load()[coll].find((x) => x.id === id);
}
export function insert(coll, obj) {
  const item = { id: uid(), createdAt: new Date().toISOString(), ...obj };
  load()[coll].unshift(item);
  save();
  return item;
}
export function update(coll, id, patch) {
  const item = get(coll, id);
  if (!item) return null;
  Object.assign(item, patch, { updatedAt: new Date().toISOString() });
  save();
  return item;
}
export function remove(coll, id) {
  const d = load();
  const before = d[coll].length;
  d[coll] = d[coll].filter((x) => x.id !== id);
  save();
  return d[coll].length !== before;
}
export function config() {
  return load().config;
}
export function setConfig(patch) {
  const c = load().config;
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in EMPTY.config)) continue;
    if (typeof v !== 'string') continue;
    c[k] = v.trim();
  }
  save();
  return c;
}
