// Usado pelo instalador: põe no data/db.json as chaves que vieram no pacote
// (config-inicial.json, ex.: a do Pixabay), só nos campos que estão vazios.
// Nunca mostra as chaves. Rode com o Faísca fechado.
import fs from 'node:fs';
import path from 'node:path';

const ini = process.argv[2];
if (!ini || !fs.existsSync(ini)) process.exit(0);
const extra = JSON.parse(fs.readFileSync(ini, 'utf8')).config || {};
const dir = process.env.FAISCA_DATA_DIR || path.join(process.cwd(), 'data');
const file = path.join(dir, 'db.json');
fs.mkdirSync(dir, { recursive: true });
let db = {};
if (fs.existsSync(file)) {
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { console.log('  db.json ilegível: não mexi nas configurações.'); process.exit(0); }
}
db.config = db.config || {};
const postos = [];
for (const [k, v] of Object.entries(extra)) {
  if (v && !String(db.config[k] || '').trim()) { db.config[k] = v; postos.push(k); }
}
if (postos.length) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 2));
  fs.renameSync(file + '.tmp', file);
}
const nomes = { pixabayKey: 'chave do Pixabay (fotos de fundo)' };
console.log(postos.length ? `  Configurado: ${postos.map((k) => nomes[k] || k).join(', ')}.` : '  Nada a configurar (os campos já estavam preenchidos).');
