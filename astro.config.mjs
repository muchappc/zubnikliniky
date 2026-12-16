import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';

// Přesměrování sloučených duplicit a stránky ukončených ordinací (seznam zapisuje src/lib/data.ts při buildu).
let excluded;
const isExcluded = (p) => {
  if (!excluded) {
    try { excluded = new Set(JSON.parse(fs.readFileSync('node_modules/.cache/sitemap-exclude.json', 'utf8'))); } catch { excluded = new Set(); }
  }
  return excluded.has(new URL(p).pathname.replace(/\/$/, ''));
};

export default defineConfig({
  site: 'https://www.zubnikliniky.cz',
  output: 'static',
  adapter: vercel(),
  trailingSlash: 'never',
  // Odhlášení jedním klikem (List-Unsubscribe-Post) posílá poštovní server bez hlavičky Origin.
  // Všechna API berou JSON a stránka potvrzení je chráněná podepsaným odkazem, kontrola původu formulářů tu nic nepřidá.
  security: { checkOrigin: false },
  integrations: [sitemap({ filter: (p) => !p.includes('/admin') && !p.includes('/hledat') && !p.includes('/recenze/') && !isExcluded(p) })],
});
