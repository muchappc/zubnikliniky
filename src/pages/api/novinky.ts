// Přihlášení k měsíčnímu přehledu pro ordinace z formuláře na /pro-zubare/novinky (s potvrzením e-mailem).
import { handler, json, str, email, hash, db, HttpError, sendMail, adminEmail } from '../../lib/server';
import { subscribeClinicNews } from '../../lib/newsletter';
export const prerender = false;

export const POST = handler(async (b, { ip }) => {
  const mail = email(b.email);
  const okres = str(b.okres, { min: 1, max: 80, name: 'Okres' });
  const clinicName = str(b.clinic_name, { max: 200, name: 'Ordinace' });
  const source = str(b.source, { max: 40, name: 'Zdroj' }) || 'web';
  if (!b.consent) throw new HttpError(400, 'Pro přihlášení je potřeba souhlas se zasíláním přehledu.');
  const ih = ip ? hash(ip) : null;
  if (ih) {
    const { count } = await db().from('clinic_newsletter').select('id', { count: 'exact', head: true }).eq('ip_hash', ih).gte('created_at', new Date(Date.now() - 3600e3).toISOString());
    if ((count ?? 0) >= 5) throw new HttpError(429, 'Z tohoto připojení přišlo hodně přihlášek. Zkuste to prosím za hodinu.');
  }
  const r = await subscribeClinicNews({ email: mail, okres, clinicName, source, ipHash: ih });
  if (r === 'confirm_sent' && adminEmail().length) {
    await sendMail({ to: adminEmail(), subject: `[novinky] nová přihláška (čeká na potvrzení): ${clinicName || mail}`, text: `${mail}\nOrdinace: ${clinicName || '—'}\nOkres: ${okres}\nZdroj: ${source}` });
  }
  const message = r === 'already'
    ? 'Přehled už odebíráte, děkuji. Údaje jsem aktualizoval.'
    : r === 'confirm_pending'
      ? 'Potvrzovací e-mail už je na cestě – zkontrolujte prosím schránku včetně složky Hromadné nebo Spam.'
      : 'Skoro hotovo: poslal jsem vám e-mail s potvrzovacím odkazem. Bez potvrzení vám nic posílat nebudu.';
  return json({ ok: true, message });
});
