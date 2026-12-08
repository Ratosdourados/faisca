// Vendas da Kiwify (https://docs.kiwify.com.br). A API aceita no máximo
// 90 dias por consulta, então o último ano é buscado em janelas.
import * as store from './store.js';

const BASE = 'https://public-api.kiwify.com/v1';
let token = null;
let tokenExp = 0;
let cache = { at: 0, sales: [] };

export function configured() {
  const c = store.config();
  return !!(c.kiwifyClientId && c.kiwifyClientSecret && c.kiwifyAccountId);
}

async function auth() {
  if (token && Date.now() < tokenExp) return token;
  const c = store.config();
  const r = await fetch(`${BASE}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.kiwifyClientId, client_secret: c.kiwifyClientSecret }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Kiwify: ${j.message || j.error || r.status}`);
  token = j.access_token;
  tokenExp = Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60000;
  return token;
}

async function kget(path, params) {
  const t = await auth();
  const r = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${t}`, 'x-kiwify-account-id': store.config().kiwifyAccountId },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Kiwify: ${j.message || j.error || r.status}`);
  return j;
}

const PAID = new Set(['paid', 'approved', 'authorized']);
const ymd = (d) => d.toISOString().slice(0, 10);

// Valor líquido em reais. A API devolve inteiros em centavos.
function amountOf(s) {
  const cents = s.payment?.net_amount ?? s.net_amount ?? s.payment?.charge_amount ?? 0;
  return Number(cents) / 100;
}

export async function listProducts() {
  if (!configured()) return [];
  const j = await kget('/products', { page_size: '100', page_number: '1' });
  return (j.data || []).map((p) => ({ id: p.id, name: p.name }));
}

// Vendas aprovadas dos últimos `days` dias (cache de 30 min).
export async function sales({ days = 365, force = false } = {}) {
  if (!configured()) return [];
  if (!force && Date.now() - cache.at < 30 * 60000) return cache.sales;
  const out = [];
  const end = new Date();
  for (let off = 0; off < days; off += 89) {
    const e = new Date(end.getTime() - off * 86400000);
    const s = new Date(e.getTime() - Math.min(89, days - off) * 86400000);
    for (let page = 1; page <= 50; page++) {
      const j = await kget('/sales', { start_date: ymd(s), end_date: ymd(e), page_size: '100', page_number: String(page), view_full_sale_details: 'true' });
      const data = j.data || [];
      for (const it of data) {
        if (!PAID.has(it.status)) continue;
        out.push({ id: it.id, date: String(it.approved_date || it.created_at || '').slice(0, 10), productId: it.product?.id || null, productName: it.product?.name || '', amount: amountOf(it) });
      }
      if (data.length < 100) break;
    }
  }
  const unique = [...new Map(out.map((x) => [x.id, x])).values()];
  cache = { at: Date.now(), sales: unique };
  return unique;
}
