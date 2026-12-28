// Sdílená logika pro dodatečné předání poptávky ordinaci a pro e-mail pacientovi, když ordinace nemá kontakt.
import { db, sendMail, siteUrl, adminEmail, inquiryFeedbackLink } from './server';
import { INSURER_BY_CODE, slugify } from './taxonomy.mjs';
import { clinicMail } from '../pages/api/inquiry';

export async function forwardInquiry(inquiryId: string): Promise<{ ok: boolean; message: string }> {
  const { data: q } = await db().from('inquiries').select('*').eq('id', inquiryId).maybeSingle();
  if (!q) return { ok: false, message: 'Poptávka nenalezena.' };
  const { data: c } = await db().from('clinics').select('id, slug, display_name, email').eq('id', q.clinic_id).maybeSingle();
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
      ? `Tyto ordinace ve vašem okolí podle nedávno ověřených informací berou nové pacienty:\n${altLines(alts)}`
      : `Zkuste jiné ordinace v okolí – ty, u kterých vím, že berou nové pacienty, jsou na stránce města nahoře: ${cityUrl}`,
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

// Zpětná vazba od pacienta: pár dní po předání se zeptám, jestli se ordinace ozvala.
// Jeden e-mail na pacienta, i když psal víc ordinacím (každá ordinace má vlastní odkazy Ano / Ne).
// Servisní zpráva k poptávce, kterou pacient sám odeslal – žádná nabídka v textu.
export async function askPatientFeedback(mail: string, items: { id: string; clinic: string }[]): Promise<{ ok: boolean; message: string }> {
  if (!mail || !items.length) return { ok: false, message: 'Chybí e-mail nebo poptávky.' };
  const one = items.length === 1;
  const lines = items.map((q) =>
    `${one ? '' : `${q.clinic}\n`}  Ano, ozvali se: ${inquiryFeedbackLink(q.id, 'ano')}\n  Ne, neozvali se: ${inquiryFeedbackLink(q.id, 'ne')}`).join('\n\n');
  const text = `Dobrý den,

před pár dny jste přes zubnikliniky.cz poslali poptávku ${one ? `ordinaci ${items[0].clinic}` : `${items.length} ordinacím`}. Ozvala se vám ${one ? 'ordinace' : 'některá z nich'}?

Stačí jedno kliknutí:

${lines}

Když se nikdo neozval, ukážu vám ordinace v okolí, které podle nedávno ověřených informací berou nové pacienty. Vaše odpověď mi zároveň pomáhá zjistit, které ordinace na poptávky reagují.

Na tento e-mail už nemusíte nic dalšího dělat. Další připomínky k této poptávce vám chodit nebudou.

Martin Mucha
zubnikliniky.cz`;
  const sent = await sendMail({ to: mail, replyTo: adminEmail()[0], subject: one ? `Ozvala se vám ordinace ${items[0].clinic}?` : 'Ozvala se vám některá z ordinací?', text });
  const ids = items.map((q) => q.id);
  // Označím i při neúspěchu odeslání, ať se e-mail nezkouší každou hodinu dokola.
  await db().from('inquiries').update({ feedback_asked_at: new Date().toISOString() }).in('id', ids);
  return sent ? { ok: true, message: `Dotaz na zpětnou vazbu → ${mail} (${ids.length})` } : { ok: false, message: `Dotaz na zpětnou vazbu se nepodařilo odeslat → ${mail}` };
}

export type Alternative ={ name: string; city: string; url: string; km: number; status: 'ano' | 'omezene' };

// Ordinace v okolí, které (ověřeně) berou nové pacienty – pro pacienta, jehož poptávka nemusí dojít.
export async function nearbyAccepting(c: { id: string; lat: number | null; lng: number | null }, typeKey: string, limit = 3, maxKm = 40): Promise<Alternative[]> {
  if (c.lat == null || c.lng == null) return [];
  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  let q = db().from('clinics').select('id, slug, display_name, city, lat, lng, accepts_new, categories, treats_kids')
    .eq('hidden', false).in('accepts_new', ['ano', 'omezene']).gte('accepts_new_checked_at', since).neq('id', c.id).not('lat', 'is', null);
  if (typeKey === 'hygiena') q = q.contains('categories', ['dentalni-hygiena']);
  const kidsFirst = typeKey === 'novy-dite'; // rodičům nejdřív ordinace, které potvrdily, že ošetřují děti
  const { data } = await q.limit(500);
  const rad = Math.PI / 180;
  const dist = (a: number, b: number) => {
    const dLat = (a - c.lat!) * rad, dLng = (b - c.lng!) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(c.lat! * rad) * Math.cos(a * rad) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(x));
  };
  return (data ?? [])
    .map((x: any) => ({ name: x.display_name, city: x.city, url: `${siteUrl()}/zubar/${x.slug}`, km: Math.round(dist(x.lat, x.lng)), status: x.accepts_new, kids: !!x.treats_kids }))
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => (kidsFirst ? Number(b.kids) - Number(a.kids) : 0) || (a.status === b.status ? 0 : a.status === 'ano' ? -1 : 1) || a.km - b.km)
    .slice(0, limit)
    .map(({ kids, ...x }) => x);
}

const kmBetween = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
};

export type ReferralReason = 'neprijima' | 'bez-kontaktu' | 'ordinace-odmitla';

// Předání poptávky z okolí (pilot zdarma, později prémiová funkce).
// Jen když pacient souhlasil (referral_ok) a jen ordinacím, které nedávno potvrdily příjem
// nových pacientů A zapnuly si předávání poptávek z okolí (referral_consent_at).
export async function referInquiry(inquiryId: string, reason: ReferralReason, limit = 2, maxKm = 25): Promise<{ ok: boolean; message: string; clinics: string[] }> {
  const none = (message: string) => ({ ok: false, message, clinics: [] as string[] });
  const { data: q } = await db().from('inquiries').select('*').eq('id', inquiryId).maybeSingle();
  if (!q) return none('Poptávka nenalezena.');
  if (!q.referral_ok) return none('Pacient nesouhlasil s předáním do okolí.');
  const { count } = await db().from('inquiry_referrals').select('id', { count: 'exact', head: true }).eq('inquiry_id', q.id);
  if ((count ?? 0) > 0) return none('Poptávka už byla předána do okolí.');
  const { data: orig } = await db().from('clinics').select('id, display_name, lat, lng').eq('id', q.clinic_id).maybeSingle();
  if (!orig || orig.lat == null || orig.lng == null) return none('Ordinace nemá polohu.');

  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  const { data } = await db().from('clinics').select('id, slug, display_name, city, email, lat, lng, accepts_new, treats_kids')
    .eq('hidden', false).in('accepts_new', ['ano', 'omezene']).gte('accepts_new_checked_at', since)
    .not('referral_consent_at', 'is', null).not('email', 'is', null).not('inquiry_optout', 'is', true)
    .contains('categories', [q.patient_type === 'hygiena' ? 'dentalni-hygiena' : 'zubar'])
    .neq('id', orig.id).not('lat', 'is', null).limit(500);
  const targets = (data ?? [])
    .map((x: any) => ({ ...x, km: Math.round(kmBetween(orig.lat, orig.lng, x.lat, x.lng)) }))
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => (q.patient_type === 'novy-dite' ? Number(!!b.treats_kids) - Number(!!a.treats_kids) : 0)
      || (a.accepts_new === b.accepts_new ? 0 : a.accepts_new === 'ano' ? -1 : 1) || a.km - b.km)
    .slice(0, limit);
  if (!targets.length) return none('V okolí není ordinace se zapnutým předáváním poptávek.');

  const ins = INSURER_BY_CODE[q.insurer] ? `${INSURER_BY_CODE[q.insurer].short} (${q.insurer})` : 'neuvedeno / samoplátce';
  const done: typeof targets = [];
  for (const t of targets) {
    const m = clinicMail(t, { name: q.name, phone: q.phone, mail: q.email, typeKey: q.patient_type, ins, message: q.message ?? '', sentAt: q.created_at, referral: true });
    if (!(await sendMail({ to: t.email, replyTo: q.email, ...m }))) continue;
    await db().from('inquiry_referrals').insert({ inquiry_id: q.id, clinic_id: t.id, reason, km: t.km });
    await db().rpc('track_event', { p_clinic: t.id, p_kind: 'inquiry' });
    done.push(t);
  }
  if (!done.length) return none('E-maily ordinacím se nepodařilo odeslat.');

  const why = reason === 'bez-kontaktu'
    ? `Ordinaci ${orig.display_name} bohužel nemám jak vaši poptávku předat.`
    : `Ordinace ${orig.display_name} teď nové pacienty nepřijímá.`;
  await sendMail({
    to: q.email, replyTo: adminEmail()[0], subject: `Vaši poptávku jsem předal ordinacím v okolí`,
    text: `Dobrý den,\n\n${why} Jak jste při odeslání poptávky souhlasil(a), předal jsem ji ordinacím ve vašem okolí, které mi potvrdily, že nové pacienty berou:\n\n${done.map((t) => `• ${t.display_name}, ${t.city} (${t.km} km): ${siteUrl()}/zubar/${t.slug}`).join('\n')}\n\nOrdinace se vám ozve na telefon ${q.phone} nebo e-mail. O přijetí rozhoduje vždy ordinace.\n\nS pozdravem\nMartin Mucha\nzubnikliniky.cz`,
  });
  if (adminEmail().length) await sendMail({
    to: adminEmail(), subject: `[předáno do okolí] ${q.name} → ${done.map((t) => t.display_name).join(', ')}`,
    text: `Původní ordinace: ${orig.display_name}\nDůvod: ${reason}\nPředáno: ${done.map((t) => `${t.display_name}, ${t.city} (${t.km} km)`).join('; ')}`,
  });
  return { ok: true, message: `Předáno: ${done.map((t) => t.display_name).join(', ')}`, clinics: done.map((t) => t.display_name) };
}

export const altLines = (alts: Alternative[]) =>
  alts.map((a) => `• ${a.name}, ${a.city} (${a.km} km, ${a.status === 'ano' ? 'bere nové pacienty' : 'bere omezeně'}): ${a.url}`).join('\n');

export const ZNP_URL = () => `${siteUrl()}/zubar-na-pojistovnu`;

export type CopyTarget = { id: string; name: string; city: string; url: string; km: number; status: 'ano' | 'omezene' | null };

// Ordinace v okolí, kterým může pacient jedním klikem poslat stejnou poptávku (vybírá sám na potvrzovací obrazovce).
// Jen ordinace, kterým poptávku umím doručit (mají e-mail, neodhlásily se) a které nepotvrdily, že neberou.
// Přednost: ověřeně „bere“, pak „omezeně“, pak neověřené; u dětí nejdřív ty, které potvrdily, že děti ošetřují.
export async function nearbyForCopy(
  orig: { id: string; lat: number | null; lng: number | null; categories?: string[] | null },
  typeKey: string, exclude: string[] = [], limit = 4, maxKm = 25,
): Promise<CopyTarget[]> {
  if (orig.lat == null || orig.lng == null) return [];
  const cat = typeKey === 'hygiena' ? 'dentalni-hygiena' : orig.categories?.[0] === 'ortodoncie' ? 'ortodoncie' : 'zubar';
  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  const base = (km: number) => db().from('clinics').select('id, slug, display_name, city, lat, lng, accepts_new, accepts_new_checked_at, treats_kids')
    .eq('hidden', false).not('email', 'is', null).neq('email', '').not('inquiry_optout', 'is', true)
    .contains('categories', [cat]).neq('id', orig.id)
    .gte('lat', orig.lat! - km / 111).lte('lat', orig.lat! + km / 111).gte('lng', orig.lng! - km / 70).lte('lng', orig.lng! + km / 70);
  // 1) ověřeně berou (malá množina) v celém okruhu, 2) ostatní v postupně větším okruhu (v Praze jsou jich v 25 km stovky).
  const { data: verified } = await base(maxKm).in('accepts_new', ['ano', 'omezene']).gte('accepts_new_checked_at', since).limit(500);
  let rest: any[] = [];
  for (const km of [3, 8, maxKm]) {
    const { data: r } = await base(Math.min(km, maxKm)).limit(1000);
    rest = r ?? [];
    if (rest.length >= limit * 3 || km >= maxKm) break;
  }
  const seen = new Set<string>();
  const data = [...(verified ?? []), ...rest].filter((x: any) => !seen.has(x.id) && !!seen.add(x.id));
  const rank = (x: any) => {
    const fresh = !!x.accepts_new_checked_at && x.accepts_new_checked_at.slice(0, 10) >= since;
    return fresh && x.accepts_new === 'ano' ? 0 : fresh && x.accepts_new === 'omezene' ? 1 : 2;
  };
  const kidsFirst = typeKey === 'novy-dite';
  return data
    .filter((x: any) => x.accepts_new !== 'ne' && !exclude.includes(x.id))
    .map((x: any) => ({ x, km: kmBetween(orig.lat!, orig.lng!, x.lat, x.lng), r: rank(x) }))
    .filter((o) => o.km <= maxKm)
    .sort((a, b) => a.r - b.r || (kidsFirst ? Number(!!b.x.treats_kids) - Number(!!a.x.treats_kids) : 0) || a.km - b.km)
    .slice(0, limit)
    .map(({ x, km, r }) => ({ id: x.id, name: x.display_name, city: x.city, url: `${siteUrl()}/zubar/${x.slug}`, km: Math.max(1, Math.round(km)), status: r === 0 ? 'ano' : r === 1 ? 'omezene' : null }));
}
