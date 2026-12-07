import type { APIRoute } from 'astro';
import { requireAdmin, json, HttpError } from '../../../lib/server';
import { notifyPatientNoContact } from '../../../lib/inquiries';
export const prerender = false;

// Pacientovi napíše, že ordinace nemá kontakt a poptávku nelze předat; nabídne alternativy a poptávku označí jako vyřízenou.
export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request);
    const { inquiry_id, city_slug } = await request.json().catch(() => ({}));
    const r = await notifyPatientNoContact(inquiry_id ?? '', city_slug);
    return r.ok ? json(r) : json({ error: r.message }, 400);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Chyba serveru.' }, 500);
  }
};
