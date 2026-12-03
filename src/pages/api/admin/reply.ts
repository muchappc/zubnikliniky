import type { APIRoute } from 'astro';
import { requireAdmin, db, sendMail, json, adminEmail, HttpError } from '../../../lib/server';
export const prerender = false;

// Vlastní odpověď pacientovi na poptávku (z administrace). Odpovědi pacienta jdou správci.
// Všechny uvedené poptávky (musí být od stejného pacienta) označí jako vyřízené.
export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request);
    const { inquiry_ids, subject, text } = await request.json().catch(() => ({}));
    if (!Array.isArray(inquiry_ids) || !inquiry_ids.length || !subject || !text) throw new HttpError(400, 'Chybí poptávka, předmět nebo text.');
    const { data: rows } = await db().from('inquiries').select('id, email').in('id', inquiry_ids);
    const to = [...new Set((rows ?? []).map((r) => r.email))];
    if (to.length !== 1) throw new HttpError(400, 'Poptávky nejsou od jednoho pacienta.');
    const ok = await sendMail({ to: to[0], replyTo: adminEmail()[0], subject, text });
    if (!ok) throw new HttpError(500, 'E-mail se nepodařilo odeslat.');
    await db().from('inquiries').update({ status: 'done', handled_at: new Date().toISOString() }).in('id', inquiry_ids);
    return json({ ok: true, message: `Odesláno na ${to[0]}` });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Chyba serveru.' }, 500);
  }
};
