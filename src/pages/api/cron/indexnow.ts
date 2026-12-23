// Hodinové oznámení změněných stránek vyhledávačům přes IndexNow (volá pg_cron v Supabase s Authorization: Bearer <REBUILD_KEY>).
// Posílá jen ordinace, jejichž veřejné údaje se změnily (sloupec clinics.public_changed_at, viz supabase/indexnow.sql)
// a které už jsou v hotovém buildu: okno (site_state.indexnow_at, site_state.last_rebuild_at], build musí běžet aspoň 15 minut.
// K profilu přidá stránku města, části města a kraje, kde se ordinace zobrazuje.
import { db, siteUrl, sendMail, adminEmail } from '../../../lib/server';
import { getClinics, getCtvrti } from '../../../lib/data';
import { indexNowKey, submitUrls } from '../../../lib/indexnow';
export const prerender = false;
const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';
const BUILD_MINUTES = 15;

export const GET = async ({ request }: { request: Request }) => {
  const auth = request.headers.get('authorization');
  if (![env('REBUILD_KEY'), env('CRON_SECRET')].some((k) => k && auth === `Bearer ${k}`)) return new Response('Unauthorized', { status: 401 });
  if (!indexNowKey()) return Response.json({ ok: false, reason: 'INDEXNOW_KEY není nastavený' });

  const sb = db();
  const { data: st } = await sb.from('site_state').select('last_rebuild_at, indexnow_at').eq('id', 1).maybeSingle();
  const until = st?.last_rebuild_at as string | null;
  if (!until) return Response.json({ ok: true, sent: 0, reason: 'zatím žádný build' });
  if (Date.now() - new Date(until).getTime() < BUILD_MINUTES * 60_000) return Response.json({ ok: true, sent: 0, reason: 'build ještě běží' });
  const since = st?.indexnow_at as string | null;
  // První spuštění: jen si poznamená výchozí bod. Celý web se poprvé odešle ručně skriptem scripts/indexnow-all.mjs.
  if (!since) {
    await sb.from('site_state').update({ indexnow_at: until }).eq('id', 1);
    return Response.json({ ok: true, sent: 0, reason: 'výchozí bod nastaven' });
  }
  if (new Date(until) <= new Date(since)) return Response.json({ ok: true, sent: 0 });

  const { data: changed, error } = await sb
    .from('clinics').select('id, slug').gt('public_changed_at', since).lte('public_changed_at', until).limit(5000);
  if (error) throw error;

  const base = siteUrl();
  const urls: string[] = [];
  if (changed?.length) {
    const live = new Map((await getClinics()).map((c) => [c.id, c]));
    const ctvrti = new Set((await getCtvrti('praha')).map((q) => q.slug));
    for (const ch of changed) {
      urls.push(`${base}/zubar/${ch.slug}`); // i skrytý/sloučený profil – vyhledávač si ověří 404 nebo přesměrování
      const c = live.get(ch.id);
      if (!c) continue;
      urls.push(`${base}/mesto/${c.city_slug}`, `${base}/kraj/${c.kraj_slug}`);
      if (c.city_part && c.part_slug) urls.push(`${base}/mesto/${c.city_slug}/${c.part_slug}`);
      if (c.ctvrt_slug && ctvrti.has(c.ctvrt_slug)) urls.push(`${base}/mesto/${c.city_slug}/${c.ctvrt_slug}`);
    }
  }

  try {
    const sent = urls.length ? await submitUrls(urls) : 0;
    await sb.from('site_state').update({ indexnow_at: until }).eq('id', 1);
    return Response.json({ ok: true, sent, clinics: changed?.length ?? 0 });
  } catch (e: any) {
    // Okno se neposune, příští hodinu se odeslání zopakuje.
    console.error('[indexnow]', e);
    // E-mail jen při prvním neúspěchu pro daný build, ať nechodí každou hodinu.
    const firstTry = Date.now() - new Date(until).getTime() < (BUILD_MINUTES + 60) * 60_000;
    if (firstTry && adminEmail().length) await sendMail({ to: adminEmail(), subject: 'IndexNow: odeslání změněných stránek selhalo', text: String(e?.message ?? e) });
    return Response.json({ ok: false, error: String(e?.message ?? e) }, { status: 502 });
  }
};
