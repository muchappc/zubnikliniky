// IndexNow (indexnow.org): web sám oznámí vyhledávačům změněné stránky, aby je rychle přeindexovaly.
// Posíláme na Seznam; podle protokolu IndexNow se oznámení sdílí i s ostatními zapojenými vyhledávači (Bing aj.).
// Klíč je v proměnné INDEXNOW_KEY a web ho vystavuje na /indexnow-key.txt (viz src/pages/indexnow-key.txt.ts).
import { siteUrl } from './server';

const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';
export const indexNowKey = () => env('INDEXNOW_KEY');
const endpoint = () => env('INDEXNOW_ENDPOINT') || 'https://search.seznam.cz/indexnow';

// Odešle adresy (nejvýš 10 000 v jednom požadavku). Vrací počet odeslaných adres, nebo vyhodí chybu.
export async function submitUrls(urls: string[]) {
  const key = indexNowKey();
  if (!key) throw new Error('Chybí INDEXNOW_KEY.');
  const base = siteUrl();
  const host = new URL(base).host;
  const list = [...new Set(urls)].filter((u) => new URL(u).host === host);
  for (let i = 0; i < list.length; i += 10000) {
    const res = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key, keyLocation: `${base}/indexnow-key.txt`, urlList: list.slice(i, i + 10000) }),
    });
    // 200 = přijato, 202 = přijato, klíč se teprve ověřuje.
    if (res.status !== 200 && res.status !== 202) throw new Error(`IndexNow ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return list.length;
}
