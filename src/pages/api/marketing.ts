import { handler, json, str, email, sendMail, adminEmail, db, HttpError } from '../../lib/server';
export const prerender = false;

// Zájem o marketing, web nebo prémium (případová studie, stránka po potvrzení ordinace). Uloží se do marketing_leads a přijde e-mail.
export const POST = handler(async (b) => {
  const clinic_name = str(b.clinic_name, { min: 3, max: 200, name: 'Ordinace' });
  const contact_name = str(b.contact_name, { min: 3, max: 100, name: 'Jméno' });
  const mail = email(b.email);
  const phone = str(b.phone, { max: 30, name: 'Telefon' });
  const message = str(b.message, { max: 4000, name: 'Zpráva' });
  const source = str(b.source, { max: 60, name: 'Zdroj' }) || 'web';
  const LABELS: Record<string, string> = { premium: 'prémiový profil', marketing: 'marketing (reklamy)', web: 'nový web' };
  const interests = ([] as unknown[]).concat(b.interest ?? []).map(String).filter((k) => k in LABELS);
  if (b.interest !== undefined && !interests.length) throw new HttpError(400, 'Zaškrtněte prosím, o co máte zájem.');
  const want = interests.map((k) => LABELS[k]).join(', ');
  const clinicId = /^[0-9a-f-]{36}$/i.test(String(b.clinic_id ?? '')) ? String(b.clinic_id) : null;
  // Uložit dřív než e-maily – zájem nesmí zůstat jen v poště.
  const { error } = await db().from('marketing_leads').insert({ clinic_id: clinicId, clinic_name, contact_name, email: mail, phone: phone || null, interests, message: message || null, source });
  if (error) console.error('[marketing] uložení selhalo', error);
  if (!adminEmail().length) throw new HttpError(503, 'Formulář zatím není nastavený. Napište mi prosím e-mailem.');
  await sendMail({
    to: adminEmail(), replyTo: mail,
    subject: `${want ? 'Zájem: ' + want : 'Zájem o marketing'} (${source}): ${clinic_name}`,
    text: `${contact_name}\n${mail}\n${phone}\n\nOrdinace: ${clinic_name}${want ? '\nZájem: ' + want : ''}\n\n${message}`,
  });
  await sendMail({ to: mail, subject: 'Vaši zprávu mám – zubnikliniky.cz', text: `Dobrý den,\n\nděkuji za zprávu ohledně ordinace ${clinic_name}. Ozvu se vám do dvou pracovních dnů.\n\nMartin Mucha\nzubnikliniky.cz` });
  return json({ ok: true, message: 'Děkuji, zprávu mám. Ozvu se vám do dvou pracovních dnů.' });
});
