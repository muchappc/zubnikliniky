// Sdílená logika pro dodatečné předání poptávky ordinaci a pro e-mail pacientovi, když ordinace nemá kontakt.
import { db, sendMail, siteUrl, adminEmail } from './server';
import { INSURER_BY_CODE, slugify } from './taxonomy.mjs';
import { clinicMail } from '../pages/api/inquiry';

export async function forwardInquiry(inquiryId: string): Promise<{ ok: boolean; message: string }> {
  const { data: q } = await db().from('inquiries').select('*').eq('id', inquiryId).maybeSingle();
  if (!q) return { ok: false, message: 'Poptávka nenalezena.' };
  const { data: c } = await db().from('clinics').select('id, slug, display_name, email, okres').eq('id', q.clinic_id).maybeSingle();
  if (!c?.email) return { ok: false, message: 'Ordinace nemá vyplněný e-mail.' };
  const ins = INSURER_BY_CODE[q.insurer] ? `${INSURER_BY_CODE[q.insurer].short} (${q.insurer})` : 'neuvedeno / samoplátce';
  const m = clinicMail(c, { name: q.name, phone: q.phone, mail: q.email, typeKey: q.patient_type, ins, message: q.message ?? '', sentAt: q.created_at });
  const sent = await sendMail({ to: c.email, replyTo: q.email, ...m });
  if (!sent) return { ok: false, message: 'E-mail se nepodařilo odeslat.' };
  await db().from('inquiries').update({ forwarded_to: c.email, status: q.status === 'done' ? 'done' : 'forwarded' }).eq('id', q.id);
  return { ok: true, message: `Předáno na ${c.email}` };
}

export async function notifyPatientNoContact(inquiryId: string, citySlug?: string): Promise<{ ok: boolean; message: string }> {
  const { data: q } = await db().from('inquiries').select('*').eq('id', inquiryId).maybeSingle();
  if (!q) return { ok: false, message: 'Poptávka nenalezena.' };
  const { data: c } = await db().from('clinics').select('id, display_name, city, lat, lng').eq('id', q.clinic_id).maybeSingle();
  if (!c) return { ok: false, message: 'Ordinace nenalezena.' };
  const alts = await nearbyAccepting(c, q.patient_type);
  const cityUrl = `${siteUrl()}/mesto/${citySlug || slugify(c.city)}`;
  const hyg = q.patient_type === 'hygiena';
  const tips = [
    alts.length
      ? `Tyto ordinace ve vašem okolí mi nedávno potvrdily, že nové pacienty berou:\n${altLines(alts)}`
      : `Zkuste jiné ordinace v okolí – ty, u kterých víme, že berou nové pacienty, jsou na stránce města nahoře: ${cityUrl}`,
    hyg
      ? `Dentální hygienu nabízí řada ordinací i samostatných hygienistek a nepotřebujete k ní smlouvu s pojišťovnou: ${siteUrl()}/obor/dentalni-hygiena`
      : `Nechte si zubaře zajistit přes pojišťovnu – zajistit vám ho je ze zákona její povinnost. Žádost za vás připravím a odešlu za 199 Kč: ${ZNP_URL()}`,
  ];
  const text = `Dobrý den,

děkuji za vaši poptávku pro ordinaci ${c.display_name} z webu zubnikliniky.cz. Bohužel vám ji nemám jak předat – ordinace nemá zveřejněný e-mail ani jiný kontakt. Nechci, aby vaše poptávka zůstala bez odpovědi.

Co můžete udělat:

${tips.map((t) => '• ' + t).join('\n\n')}

Pokud se mi podaří kontakt na ordinaci ${c.display_name} získat, poptávku jí ještě předám.

S pozdravem
Martin Mucha
zubnikliniky.cz`;
  const sent = await sendMail({ to: q.email, replyTo: adminEmail()[0], subject: `Vaše poptávka – ${c.display_name}`, text });
  if (!sent) return { ok: false, message: 'E-mail se nepodařilo odeslat.' };
  await db().from('inquiries').update({ status: 'done', handled_at: new Date().toISOString() }).eq('clinic_id', q.clinic_id).eq('email', q.email).is('forwarded_to', null);
  return { ok: true, message: `Napsáno pacientovi ${q.email}` };
}

export type Alternative = { name: string; city: string; url: string; km: number; status: 'ano' | 'omezene' };

// Ordinace v okolí, které (ověřeně) berou nové pacienty – pro pacienta, jehož poptávka nemusí dojít.
export async function nearbyAccepting(c: { id: string; lat: number | null; lng: number | null }, typeKey: string, limit = 3, maxKm = 40): Promise<Alternative[]> {
  if (c.lat == null || c.lng == null) return [];
  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  let q = db().from('clinics').select('id, slug, display_name, city, lat, lng, accepts_new, categories')
    .eq('hidden', false).in('accepts_new', ['ano', 'omezene']).gte('accepts_new_checked_at', since).neq('id', c.id).not('lat', 'is', null);
  if (typeKey === 'hygiena') q = q.contains('categories', ['dentalni-hygiena']);
  const { data } = await q.limit(500);
  const rad = Math.PI / 180;
  const dist = (a: number, b: number) => {
    const dLat = (a - c.lat!) * rad, dLng = (b - c.lng!) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(c.lat! * rad) * Math.cos(a * rad) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(x));
  };
  return (data ?? [])
    .map((x: any) => ({ name: x.display_name, city: x.city, url: `${siteUrl()}/zubar/${x.slug}`, km: Math.round(dist(x.lat, x.lng)), status: x.accepts_new }))
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'ano' ? -1 : 1) || a.km - b.km)
    .slice(0, limit);
}

export const altLines = (alts: Alternative[]) =>
  alts.map((a) => `• ${a.name}, ${a.city} (${a.km} km, ${a.status === 'ano' ? 'bere nové pacienty' : 'bere omezeně'}): ${a.url}`).join('\n');

export const ZNP_URL = () => `${siteUrl()}/zubar-na-pojistovnu`;
