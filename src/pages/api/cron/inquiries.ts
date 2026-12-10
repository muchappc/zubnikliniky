// Hodinové dořešení poptávek (volá pg_cron s Authorization: Bearer <REBUILD_KEY>):
// 1) poptávky k ordinacím, kterým mezitím přibyl e-mail, předá ordinaci;
// 2) poptávkám s contact_search = 'not_found' pošle pacientovi e-mail „ordinace nemá kontakt“;
// 3) 3–14 dní po předání se pacienta zeptá, jestli se ordinace ozvala (odpověď → /poptavka/ozvali-se).
// Stav contact_search nastavuje ranní dohledávání kontaktů (naplánovaná úloha).
import { db, sendMail, adminEmail } from '../../../lib/server';
import { forwardInquiry, notifyPatientNoContact, askPatientFeedback } from '../../../lib/inquiries';
export const prerender = false;
const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';

export const GET = async ({ request }: { request: Request }) => {
  const auth = request.headers.get('authorization');
  if (![env('REBUILD_KEY'), env('CRON_SECRET')].some((k) => k && auth === `Bearer ${k}`)) return new Response('Unauthorized', { status: 401 });
  const sb = db();
  const { data: pending } = await sb
    .from('inquiries')
    .select('id, contact_search, clinics!inner(display_name, email, premium, inquiry_optout)')
    .eq('status', 'new').is('handled_at', null).is('forwarded_to', null)
    .order('created_at').limit(30);
  const log: string[] = [];
  for (const q of (pending ?? []) as any[]) {
    const c = q.clinics;
    if (c.email && (c.premium || !c.inquiry_optout)) {
      const r = await forwardInquiry(q.id);
      log.push(`${c.display_name}: ${r.message}`);
    } else if (!c.email && q.contact_search === 'not_found') {
      const r = await notifyPatientNoContact(q.id);
      log.push(`${c.display_name}: ${r.message}`);
    }
  }
  // 3) pacientům, jejichž poptávka byla předána před 3–14 dny a nikdo ji nevyřídil, pošle dotaz „Ozvala se vám ordinace?“
  const day = 864e5;
  const { data: open } = await sb
    .from('inquiries')
    .select('id, email, clinics!inner(display_name)')
    .eq('status', 'forwarded').is('handled_at', null).is('feedback_asked_at', null).not('email', 'is', null)
    .lte('created_at', new Date(Date.now() - 3 * day).toISOString())
    .gte('created_at', new Date(Date.now() - 14 * day).toISOString())
    .order('created_at').limit(50);
  const byPatient = new Map<string, { id: string; clinic: string }[]>();
  for (const q of (open ?? []) as any[]) {
    const k = String(q.email).trim().toLowerCase();
    byPatient.set(k, [...(byPatient.get(k) ?? []), { id: q.id, clinic: q.clinics.display_name }]);
  }
  for (const [mail, items] of [...byPatient].slice(0, 20)) {
    const r = await askPatientFeedback(mail, items);
    log.push(r.message);
  }
  if (log.length && adminEmail().length) {
    await sendMail({ to: adminEmail(), subject: `Poptávky dořešeny automaticky (${log.length})`, text: log.map((l) => '• ' + l).join('\n') });
  }
  return Response.json({ ok: true, done: log });
};
