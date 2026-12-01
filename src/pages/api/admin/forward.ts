import type { APIRoute } from 'astro';
import { requireAdmin, db, sendMail, json, HttpError } from '../../../lib/server';
import { INSURER_BY_CODE } from '../../../lib/taxonomy.mjs';
import { clinicMail } from '../inquiry';
export const prerender = false;

// Dodatečné předání poptávky ordinaci (např. po doplnění e-mailu ordinace).
export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request);
    const { inquiry_id } = await request.json().catch(() => ({}));
    if (!inquiry_id) throw new HttpError(400, 'Chybí poptávka.');
    const { data: q } = await db().from('inquiries').select('*').eq('id', inquiry_id).maybeSingle();
    if (!q) throw new HttpError(404, 'Poptávka nenalezena.');
    const { data: c } = await db().from('clinics').select('id, slug, display_name, email').eq('id', q.clinic_id).maybeSingle();
    if (!c?.email) throw new HttpError(400, 'Ordinace nemá vyplněný e-mail.');
    const ins = INSURER_BY_CODE[q.insurer] ? `${INSURER_BY_CODE[q.insurer].short} (${q.insurer})` : 'neuvedeno / samoplátce';
    const m = clinicMail(c, { name: q.name, phone: q.phone, mail: q.email, typeKey: q.patient_type, ins, message: q.message ?? '', sentAt: q.created_at });
    const ok = await sendMail({ to: c.email, replyTo: q.email, ...m });
    if (!ok) throw new HttpError(500, 'E-mail se nepodařilo odeslat.');
    await db().from('inquiries').update({ forwarded_to: c.email, status: q.status === 'done' ? 'done' : 'forwarded' }).eq('id', q.id);
    return json({ ok: true, message: `Předáno na ${c.email}` });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Chyba serveru.' }, 500);
  }
};
