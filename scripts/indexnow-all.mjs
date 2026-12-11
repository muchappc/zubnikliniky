// Jednorázové oznámení VŠECH stránek ze sitemapy vyhledávačům přes IndexNow (Seznam a další).
// Spustit až po nasazení s nastaveným INDEXNOW_KEY (soubor /indexnow-key.txt musí na webu vracet klíč):
//   INDEXNOW_KEY=... node scripts/indexnow-all.mjs            (jen vypíše, kolik adres by odeslal)
//   INDEXNOW_KEY=... node scripts/indexnow-all.mjs --send     (odešle)
// Další změny už posílá automaticky /api/cron/indexnow.
const SITE = process.env.PUBLIC_SITE_URL || 'https://www.zubnikliniky.cz';
const KEY = process.env.INDEXNOW_KEY;
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://search.seznam.cz/indexnow';
const send = process.argv.includes('--send');

if (!KEY) { console.error('Chybí INDEXNOW_KEY.'); process.exit(1); }

const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.text(); };

const live = (await get(`${SITE}/indexnow-key.txt`)).trim();
if (live !== KEY) { console.error(`Na ${SITE}/indexnow-key.txt není tento klíč – nejdřív nasaď web s INDEXNOW_KEY.`); process.exit(1); }

const urls = [];
for (const sm of locs(await get(`${SITE}/sitemap-index.xml`))) urls.push(...locs(await get(sm)));
console.log(`Adres ve sitemapě: ${urls.length}`);
if (!send) { console.log('Bez --send nic neodesílám.'); process.exit(0); }

const host = new URL(SITE).host;
for (let i = 0; i < urls.length; i += 10000) {
  const batch = urls.slice(i, i + 10000);
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key: KEY, keyLocation: `${SITE}/indexnow-key.txt`, urlList: batch }),
  });
  console.log(`Dávka ${i / 10000 + 1}: ${batch.length} adres → HTTP ${r.status} ${r.status >= 300 ? await r.text() : ''}`);
  if (r.status !== 200 && r.status !== 202) process.exit(1);
}
console.log('Hotovo.');
