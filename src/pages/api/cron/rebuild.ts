// Hodinová kontrola: pokud od poslední přestavby přibyly změny (potvrzení ordinací, recenze…), přestaví web.
// Volá pg_cron v Supabase s hlavičkou Authorization: Bearer <REBUILD_KEY>.
import { db, triggerRebuild } from '../../../lib/server';
import { notifyPendingReviews } from '../../../lib/reviews';
export const prerender = false;
const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';

export const GET = async ({ request }: { request: Request }) => {
  const auth = request.headers.get('authorization');
  const ok = [env('REBUILD_KEY'), env('CRON_SECRET')].some((k) => k && auth === `Bearer ${k}`);
  if (!ok) return new Response('Unauthorized', { status: 401 });
  // upozornění ordinacím na recenze, která ještě neodešla (nesmí shodit přestavbu)
  const reviews = await notifyPendingReviews().catch((e) => ({ error: (e as Error).message }));
  const { data } = await db().from('site_state').select('rebuild_pending').eq('id', 1).maybeSingle();
  if (!data?.rebuild_pending) return Response.json({ rebuilt: false, reviews });
  return Response.json({ rebuilt: await triggerRebuild({ now: true }), reviews });
};
