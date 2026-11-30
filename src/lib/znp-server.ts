// Zpracování zaplacené žádosti: uložení, žádost na pojišťovnu, potvrzení klientovi, kopie správci.
// Volá se z webhooku Stripe i z děkovací stránky – díky unikátnímu stripe_session_id proběhne jen jednou.
import type Stripe from 'stripe';
import { db, sendMail, adminEmail, escapeHtml as h, siteUrl } from './server';
import { znpInsurer, ZNP_PATH } from './znp';

const fmtDate = (iso: string) => { const [y, m, d] = iso.split('-'); return y && m && d ? `${Number(d)}. ${Number(m)}. ${y}` : iso; };

export async function processZnpSession(s: Stripe.Checkout.Session): Promise<{ ok: boolean; already?: boolean; firstName?: string; insurer?: string }> {
  if (s.payment_status !== 'paid' || s.metadata?.service !== 'znp') return { ok: false };
  const m = s.metadata;
  const ins = znpInsurer(m.insurer);
  const email = (m.email || s.customer_details?.email || '').trim();
  const row = {
    first_name: m.first_name, last_name: m.last_name, birth_date: m.birth_date, email, phone: m.phone,
    insurance_company: ins?.value ?? m.insurer, insurer_email: ins?.email ?? null,
    city: m.city || null, stripe_session_id: s.id, amount_paid: s.amount_total, currency: (s.currency || 'czk').toUpperCase(), status: 'paid', source: 'zubnikliniky',
  };
  const { error } = await db().from('znp_requests').insert(row);
  if (error) {
    if (error.code === '23505') return { ok: true, already: true, firstName: m.first_name, insurer: row.insurance_company };
    throw error;
  }

  const name = `${m.first_name} ${m.last_name}`.trim();
  const admin = adminEmail();
  const insName = ins?.label.split(' (')[0] ?? m.insurer;

  // 1) Žádost na pojišťovnu (jménem pojištěnce, odpovědi jdou rovnou jemu).
  const insurerHtml = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:640px">
<p>Vážení,</p>
<p>tímto Vás žádám o zajištění místní a časové dostupnosti stomatologické péče pro níže uvedeného pojištěnce <strong>${h(insName)}</strong>.</p>
<p>Jsem Vaším pojištěncem, ale nemám v současné době registrujícího zubního lékaře, který by mě přijal do trvalé péče a měl s Vámi uzavřenou smlouvu o poskytování a úhradě hrazených služeb. Opakované pokusy o nalezení zubního lékaře v místě bydliště byly neúspěšné.</p>
<p>Podle § 46 odst. 1 zákona č. 48/1997 Sb., o veřejném zdravotním pojištění, je zdravotní pojišťovna povinna zajistit svým pojištěncům poskytování hrazených služeb včetně jejich místní a časové dostupnosti. Limity dostupnosti stanoví nařízení vlády č. 307/2012 Sb., o místní a časové dostupnosti zdravotních služeb. Žádám Vás proto o zajištění této péče.</p>
<p>Žádám Vás o sdělení konkrétního smluvního poskytovatele zubní péče (jméno a adresa ordinace), který mě prokazatelně přijme do péče (registrace) a bude poskytovat hrazené služby.</p>
<table style="border-collapse:collapse;margin:16px 0">
<tr><td style="padding:6px 12px;border:1px solid #ddd;background:#f7f7f7"><strong>Jméno a příjmení</strong></td><td style="padding:6px 12px;border:1px solid #ddd">${h(name)}</td></tr>
<tr><td style="padding:6px 12px;border:1px solid #ddd;background:#f7f7f7"><strong>Datum narození</strong></td><td style="padding:6px 12px;border:1px solid #ddd">${h(fmtDate(m.birth_date))}</td></tr>
<tr><td style="padding:6px 12px;border:1px solid #ddd;background:#f7f7f7"><strong>Zdravotní pojišťovna</strong></td><td style="padding:6px 12px;border:1px solid #ddd">${h(insName)}${ins ? ` (${ins.code})` : ''}</td></tr>
${m.city ? `<tr><td style="padding:6px 12px;border:1px solid #ddd;background:#f7f7f7"><strong>Obec bydliště</strong></td><td style="padding:6px 12px;border:1px solid #ddd">${h(m.city)}</td></tr>` : ''}
</table>
<p>Prosím o písemné vyjádření s konkrétním návrhem zajištění péče nejpozději do 15 dnů od doručení této žádosti, a to na kontakty:</p>
<p style="margin-left:16px"><strong>Telefon:</strong> ${h(m.phone)}<br><strong>E-mail:</strong> ${h(email)}</p>
<p>Děkuji za vyřízení.</p>
<p>S pozdravem<br><strong>${h(name)}</strong></p>
</div>`;
  const insurerText = insurerHtml.replace(/<br>/g, '\n').replace(/<\/(p|tr)>/g, '\n').replace(/<\/td><td[^>]*>/g, ': ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
  // Testovací objednávka (příjmení obsahuje TEST): žádost jde správci, ne pojišťovně.
  const isTest = /test/i.test(`${m.first_name} ${m.last_name}`);
  const target = isTest ? admin[0] : (ins?.email ?? admin[0]);
  const sentInsurer = target ? await sendMail({
    to: target, replyTo: email,
    subject: `${isTest ? '[TEST – pro ' + (ins?.email ?? '?') + '] ' : ''}Žádost o zajištění stomatologické péče – ${name}`,
    text: insurerText, html: insurerHtml,
  }) : false;

  // 2) Potvrzení klientovi s kopií žádosti.
  await sendMail({
    to: email, replyTo: admin[0],
    subject: 'Žádost o zubaře je odeslaná vaší pojišťovně',
    text: `Dobrý den, ${m.first_name},\n\nděkuji za objednávku. Vaši žádost o zajištění zubaře jsem odeslal pojišťovně ${insName} (${target}). Pojišťovna se vám ozve na e-mail ${email} nebo telefon ${m.phone} – obvykle do 2–4 týdnů.\n\nCo dělat dál:\n• Až se pojišťovna ozve s kontaktem na ordinaci, zavolejte tam a domluvte si vstupní prohlídku.\n• Pokud vám pojišťovna do 21 dnů od odeslání žádosti nedá kontakt na zubaře, napište mi odpovědí na tento e-mail a vrátím vám poplatek.\n• Mezitím se můžete podívat na ordinace ve svém okolí, které berou nové pacienty: ${siteUrl()}/mesta\n\nPro kontrolu přikládám text odeslané žádosti:\n\n---\n${insurerText}\n---\n\nS pozdravem\nMartin Mucha\nzubnikliniky.cz`,
  });

  // 3) Kopie správci.
  if (admin.length) await sendMail({
    to: admin, replyTo: email,
    subject: `${sentInsurer ? '[odesláno]' : '[ODESLAT RUČNĚ]'} Zubař na pojišťovnu – ${name} (${insName})`,
    text: `Zaplacená žádost ${((s.amount_total ?? 0) / 100).toLocaleString('cs-CZ')} Kč\n\n${name}\nNarozen(a): ${fmtDate(m.birth_date)}\nPojišťovna: ${insName}\nObec: ${m.city || '-'}\nE-mail: ${email}\nTelefon: ${m.phone}\n\nŽádost odeslána na: ${sentInsurer ? target : 'NEODESLÁNO – pošli prosím ručně'}\nStripe: ${s.id}\nSlužba: ${siteUrl()}${ZNP_PATH}`,
  });

  await db().from('znp_requests').update({ emails_sent_at: new Date().toISOString() }).eq('stripe_session_id', s.id);
  return { ok: true, firstName: m.first_name, insurer: insName };
}
