// Sdílená logika pro dodatečné předání poptávky ordinaci a pro e-mail pacientovi, když ordinace nemá kontakt.
import { db, sendMail, siteUrl, adminEmail } from './server';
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
  const { data: c } = await db().from('clinics').select('display_name, city').eq('id', q.clinic_id).maybeSingle();
  if (!c) return { ok: false, message: 'Ordinace nenalezena.' };
  const cityUrl = `${siteUrl()}/mesto/${citySlug || slugify(c.city)}`;
  const hyg = q.patient_type === 'hygiena';
  const tips = [
    `Zkuste jiné ordinace v okolí – ty, u kterých víme, že berou nové pacienty, jsou na stránce města nahoře: ${cityUrl}`,
    hyg
      ? `Dentální hygienu nabízí řada ordinací i samostatných hygienistek a nepotřebujete k ní smlouvu s pojišťovnou: ${siteUrl()}/obor/dentalni-hygiena`
      : `Obraťte se na svou zdravotní pojišťovnu – zajistit vám zubaře je ze zákona její povinnost. Žádost jí za vás můžu připravit a odeslat: ${siteUrl()}/zubar-na-pojistovnu`,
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
