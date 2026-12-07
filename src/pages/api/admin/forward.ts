import type { APIRoute } from 'astro';
import { requireAdmin, json, HttpError } from '../../../lib/server';
import { forwardInquiry } from '../../../lib/inquiries';
export const prerender = false;

// Dodatečné předání poptávky ordinaci (např. po doplnění e-mailu ordinace).
export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request);
    const { inquiry_id } = await request.json().catch(() => ({}));
    if (!inquiry_id) throw new HttpError(400, 'Chybí poptávka.');
    const r = await forwardInquiry(inquiry_id);
    return r.ok ? json(r) : json({ error: r.message }, 400);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Chyba serveru.' }, 500);
  }
};
