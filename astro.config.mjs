import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.zubnikliniky.cz',
  output: 'static',
  adapter: vercel(),
  trailingSlash: 'never',
  // Odhlášení jedním klikem (List-Unsubscribe-Post) posílá poštovní server bez hlavičky Origin.
  // Všechna API berou JSON a stránka potvrzení je chráněná podepsaným odkazem, kontrola původu formulářů tu nic nepřidá.
  security: { checkOrigin: false },
  integrations: [sitemap({ filter: (p) => !p.includes('/admin') && !p.includes('/hledat') && !p.includes('/recenze/') })],
});
