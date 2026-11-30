// Po buildu přidá do .vercel/output/config.json přesměrování podle hostitele (stará doména zubarnapojistovnu.cz).
// Build Output API ignoruje "redirects" z vercel.json, proto je vkládáme přímo do routes.
import { readFileSync, writeFileSync } from 'node:fs';

const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).redirects ?? [];
const cfgPath = '.vercel/output/config.json';
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));

const toRegex = (source) => {
  const names = [];
  const re = source.replace(/\/:(\w+)\*/g, (_, n) => { names.push(n); return '(?:/(.*))?'; })
    .replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; });
  return { re: `^${re === '/' ? '/?' : re + '/?'}$`, names };
};

const routes = rules.map((r) => {
  const { re } = toRegex(r.source);
  return {
    src: re,
    has: r.has,
    headers: { Location: r.destination },
    status: r.permanent ? 301 : 302, // Google (změna adresy v GSC) vyžaduje 301
  };
});
cfg.routes = [...routes, ...cfg.routes.filter((x) => !(x.has && x.has.some((h) => h.type === 'host' && /zubarnapojistovnu/.test(h.value))))];
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
console.log(`[host-redirects] přidáno ${routes.length} přesměrování`);
