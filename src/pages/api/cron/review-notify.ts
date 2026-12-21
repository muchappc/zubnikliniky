// Ruční spouštění upozornění ordinacím na recenze (chráněno klíčem jako ostatní cron endpointy).
//   ?test=<review_id>   pošle náhled e-mailu správci, nic neoznačí
//   ?backfill=1         jednorázově upozorní ordinace na už zveřejněné recenze, které upozornění ještě nedostaly
//                       (jen recenze ověřené pacientem od 1. 12. 2026; přidejte &send=1, jinak jen vypíše, co by poslal)
import { db, adminEmail } from '../../../lib/server';
import { notifyClinicOfReview } from '../../../lib/reviews';
export const prerender = false;
// Ordinace, kterým se při jednorázovém doplnění upozornění neposílá (rozhodnutí správce 21. 12. 2026).
// Na budoucí recenze upozornění dostávají normálně.
const BACKFILL_SKIP = new Set(['b5cab8cd-5e20-4ab4-b586-e5b06882a7a6']); // DENTICS DR. BARAN, Ostrava
const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';

export const GET = async ({ request }: { request: Request }) => {
  const auth = request.headers.get('authorization');
  if (![env('REBUILD_KEY'), env('CRON_SECRET')].some((k) => k && auth === `Bearer ${k}`)) return new Response('Unauthorized', { status: 401 });
  const q = new URL(request.url).searchParams;
  const test = q.get('test');
  if (test) return Response.json({ test: await notifyClinicOfReview(test, { previewTo: adminEmail() }) });
  if (!q.get('backfill')) return new Response('Použijte ?test=<review_id> nebo ?backfill=1[&send=1]', { status: 400 });
  const { data, error } = await db().from('reviews').select('id, clinic_id, rating, verified_at')
    .eq('status', 'published').is('clinic_notified_at', null).gte('verified_at', '2026-12-01').order('verified_at').limit(50);
  if (error) return new Response(error.message, { status: 500 });
  const todo = (data ?? []).filter((r) => !BACKFILL_SKIP.has(r.clinic_id));
  const skipped = (data ?? []).filter((r) => BACKFILL_SKIP.has(r.clinic_id)).map((r) => r.id);
  if (!q.get('send')) return Response.json({ dryRun: true, count: todo.length, reviews: todo, skipped });
  const out: Record<string, string> = {};
  for (const r of todo) out[r.id] = await notifyClinicOfReview(r.id);
  return Response.json({ sent: out, skipped });
};
