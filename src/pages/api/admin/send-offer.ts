import type { APIRoute } from 'astro';
import { requireAdmin, db, sendMail, json, adminEmail, HttpError } from '../../../lib/server';
import { offerMail } from '../cron/offers';
export const prerender = false;

// Ruční odeslání nabídky konkrétní ordinaci (rozhoduje správce).
export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request);
    const { clinic_id } = await request.json().catch(() => ({}));
    const { data: c } = await db().from('clinics').select('id, slug, display_name, city, email, web, accepts_new').eq('id', clinic_id ?? '').maybeSingle();
    if (!c?.email) throw new HttpError(400, 'Ordinace nemá e-mail.');
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const { data: st } = await db().from('clinic_stats').select('kind, count').eq('clinic_id', c.id).gte('day', since);
    const sum = (k: string) => (st ?? []).filter((r: any) => r.kind === k).reduce((s: number, r: any) => s + r.count, 0);
    const m = offerMail(c, sum('view'), sum('inquiry'));
    m.text = m.text.replace(/\n---\n.*$/s, ''); m.html = m.html.replace(/<p style="margin-top:26px[^]*?<\/p>/, '');
    if (!(await sendMail({ to: c.email, replyTo: adminEmail()[0], ...m }))) throw new HttpError(500, 'E-mail se nepodařilo odeslat.');
    await db().from('clinics').update({ offer_sent_at: new Date().toISOString() }).eq('id', c.id);
    return json({ ok: true, message: `Nabídka odeslána na ${c.email}` });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Chyba serveru.' }, 500);
  }
};
