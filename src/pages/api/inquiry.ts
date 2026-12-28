import { handler, json, db, getClinic, str, email, hash, sendMail, adminEmail, siteUrl, clinicLink, escapeHtml as h, HttpError, inquiryCopyToken } from '../../lib/server';
import { INSURER_BY_CODE } from '../../lib/taxonomy.mjs';
import { nearbyAccepting, altLines, ZNP_URL, referInquiry, nearbyForCopy } from '../../lib/inquiries';
export const prerender = false;

export const TYPES: Record<string, string> = {
  'novy-dospely': 'Registrace nového pacienta (dospělý)', 'novy-dite': 'Registrace dítěte',
  jednorazove: 'Jednorázové ošetření / bolest', hygiena: 'Dentální hygiena', jine: 'Jiné',
};
const SHORT: Record<string, string> = {
  'novy-dospely': 'registrace (dospělý)', 'novy-dite': 'registrace dítěte',
  jednorazove: 'jednorázové ošetření', hygiena: 'dentální hygiena', jine: 'dotaz',
};

// E-mail ordinaci s poptávkou, tlačítky pro potvrzení stavu a možností odhlášení.
// referral: poptávka předaná z okolí (pacient ji původně poslal jiné ordinaci, která ho nemůže přijmout).
export function clinicMail(c: { id: string; slug: string; display_name: string }, p: { name: string; phone: string; mail: string; typeKey: string; ins: string; message: string; sentAt?: string; referral?: boolean; copy?: boolean }) {
  const type = TYPES[p.typeKey] ?? 'Jiné';
  const insShort = p.ins.split(' (')[0];
  const profile = `${siteUrl()}/zubar/${c.slug}`;
  const unsub = clinicLink(c.id, 'odhlasit');
  const subject = `${p.referral ? 'Pacient z okolí' : 'Nový pacient'}: ${SHORT[p.typeKey] ?? 'dotaz'}${insShort && !insShort.startsWith('neuvedeno') ? ', ' + insShort : ''} – ${p.name}`;
  const intro = p.referral
    ? 'zubaře hledá pacient z vašeho okolí. Poptávku původně poslal jiné ordinaci, která ho teď nemůže přijmout, a souhlasil s předáním ordinaci v okolí. Posílám ji vám, protože jste si předávání poptávek z okolí zapnuli:'
    : p.copy
      ? 'přes web zubnikliniky.cz vás kontaktoval pacient, který hledá zubaře. Stejnou poptávku sám poslal i několika dalším ordinacím v okolí, takže se vyplatí ozvat se brzy. Předávám vám ji:'
      : 'přes web zubnikliniky.cz vás kontaktoval pacient, který hledá zubaře. Předávám vám jeho poptávku:';
  const why = p.referral
    ? 'E-mail jste dostali, protože jste si na zubnikliniky.cz zapnuli předávání poptávek pacientů z okolí a pacient souhlasil s předáním údajů.'
    : 'E-mail jste dostali, protože pacient vyplnil poptávku na profilu vaší ordinace a souhlasil s předáním údajů.';
  const rows: [string, string][] = [['Jméno', p.name], ['Telefon', p.phone], ['E-mail', p.mail], ['Zájem o', type], ['Pojišťovna', p.ins], ...(p.sentAt ? [['Odesláno pacientem', new Date(p.sentAt).toLocaleString('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })] as [string, string]] : [])];

  const text = `Dobrý den,

${intro}

${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}
Zpráva: ${p.message || '(bez zprávy)'}

Pacientovi můžete odpovědět přímo na tento e-mail – odpověď půjde rovnou jemu. Nebo mu zavolejte.

Berete teď nové pacienty? Stačí kliknout, údaj se propíše na váš profil:
Ano, beru: ${clinicLink(c.id, 'ano')}
Jen omezeně: ${clinicLink(c.id, 'omezene')}
Ne, neberu: ${clinicLink(c.id, 'ne')}

Pokud nové pacienty nepřijímáte, budu rád, když to pacientovi krátce napíšete, ať zbytečně nečeká.

S pozdravem
zubnikliniky.cz – Martin Mucha

---
${why} Profil a úprava údajů: ${profile}
Nechcete poptávky dostávat? ${unsub}`;

  const btn = (href: string, label: string, primary = false) =>
    `<a href="${h(href)}" style="display:inline-block;margin:0 6px 8px 0;padding:10px 16px;border-radius:4px;text-decoration:none;font-weight:600;font-size:14px;${primary ? 'background:#034758;color:#ffffff;' : 'background:#ffffff;color:#034758;border:1px solid #9fd8da;'}">${label}</a>`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#06303b;max-width:560px">
<p>Dobrý den,</p>
<p>${h(intro)}</p>
<table style="border-collapse:collapse;margin:6px 0 14px;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#4b6b72">${k}</td><td style="padding:3px 0"><strong>${h(v)}</strong></td></tr>`).join('')}</table>
${p.message ? `<p style="background:#f2f8f8;border-left:3px solid #00bec1;padding:10px 14px;margin:0 0 14px">${h(p.message).replace(/\n/g, '<br>')}</p>` : ''}
<p>Pacientovi můžete <strong>odpovědět přímo na tento e-mail</strong> – odpověď půjde rovnou jemu. Nebo mu zavolejte.</p>
<p style="margin:22px 0 8px"><strong>Berete teď nové pacienty?</strong> Stačí kliknout, údaj se propíše na váš profil:</p>
<p style="margin:0 0 14px">${btn(clinicLink(c.id, 'ano'), 'Ano, beru', true)}${btn(clinicLink(c.id, 'omezene'), 'Jen omezeně')}${btn(clinicLink(c.id, 'ne'), 'Ne, neberu')}</p>
<p>Pokud nové pacienty nepřijímáte, budu rád, když to pacientovi krátce napíšete, ať zbytečně nečeká.</p>
<p>S pozdravem<br>zubnikliniky.cz – Martin Mucha</p>
<p style="margin-top:26px;padding-top:12px;border-top:1px solid #d5e4e5;font-size:12px;color:#6b8a90">${p.referral ? h(why) : 'E-mail jste dostali, protože pacient vyplnil poptávku na <a href="' + h(profile) + '" style="color:#6b8a90">profilu vaší ordinace</a> a souhlasil s předáním údajů.'} Na profilu si můžete zdarma upravit údaje. Nechcete poptávky dostávat? <a href="${h(unsub)}" style="color:#6b8a90">Odhlásit</a>.</p>
</div>`;
  return { subject, text, html, headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

export const POST = handler(async (b, { ip }) => {
  const c = await getClinic(b.clinic_id);
  const name = str(b.name, { min: 3, max: 100, name: 'Jméno' });
  const phone = str(b.phone, { min: 9, max: 30, name: 'Telefon' });
  const mail = email(b.email);
  const message = str(b.message, { max: 2000, name: 'Zpráva' });
  const type = TYPES[b.patient_type] ?? 'Jiné';
  const ins = INSURER_BY_CODE[b.insurer] ? `${INSURER_BY_CODE[b.insurer].short} (${b.insurer})` : 'neuvedeno / samoplátce';
  if (!b.consent) throw new HttpError(400, 'Pro odeslání potřebuji váš souhlas s předáním údajů ordinaci.');
  const ih = ip ? hash(ip) : null;
  if (ih) {
    const { count } = await db().from('inquiries').select('id', { count: 'exact', head: true }).eq('ip_hash', ih).gte('created_at', new Date(Date.now() - 3600e3).toISOString());
    if ((count ?? 0) >= 5) throw new HttpError(429, 'Odeslali jste hodně poptávek najednou. Zkuste to prosím za hodinu.');
  }

  // Poptávka jde ordinaci přímo, pokud má e-mail a neodhlásila se (prémiové vždy).
  const target = c.email && (c.premium || !c.inquiry_optout) ? c.email : null;
  const body = `Poptávka z webu zubnikliniky.cz\n\nOrdinace: ${c.display_name}\nTyp: ${type}\nJméno: ${name}\nTelefon: ${phone}\nE-mail: ${mail}\nPojišťovna: ${ins}\n\n${message || '(bez zprávy)'}\n\nProfil: ${siteUrl()}/zubar/${c.slug}`;

  let sent = false;
  if (target) {
    const m = clinicMail(c, { name, phone, mail, typeKey: b.patient_type, ins, message });
    sent = await sendMail({ to: target, replyTo: mail, ...m });
  }
  const referralOk = !!b.referral;
  const { data: row, error } = await db().from('inquiries').insert({
    clinic_id: c.id, name, phone, email: mail, insurer: b.insurer || null, patient_type: b.patient_type, message,
    forwarded_to: sent ? target : null, status: sent ? 'forwarded' : 'new', ip_hash: ih, referral_ok: referralOk,
  }).select('id').single();
  if (error) throw error;
  await db().rpc('track_event', { p_clinic: c.id, p_kind: 'inquiry' });

  const tag = sent ? `[odesláno ordinaci${c.premium ? ', prémium' : ''}]` : c.email && c.inquiry_optout ? '[PŘEDAT – ordinace se odhlásila]' : c.email ? '[PŘEDAT – e-mail se nepodařilo odeslat]' : '[PŘEDAT – ordinace nemá e-mail]';
  if (adminEmail().length) await sendMail({ to: adminEmail(), replyTo: mail, subject: `${tag} Poptávka – ${c.display_name}`, text: body + (sent ? `\n\nOdesláno na: ${target}` : '') });
  // Předání do okolí hned: ordinace potvrdila, že nebere, nebo jí poptávku nemám jak předat.
  // U neověřených ordinací počkám, až ordinace v e-mailu klikne „Ne, neberu“ (viz /ordinace/potvrzeni).
  const referReason = c.accepts_new === 'ne' ? 'neprijima' : !target ? 'bez-kontaktu' : null;
  const referred = referralOk && referReason ? await referInquiry(row.id, referReason).catch(() => null) : null;
  // Pacientovi nabídnu ověřené ordinace v okolí (zvlášť když poptávka nejde ordinaci přímo) a u registrace i zajištění přes pojišťovnu.
  const alts = await nearbyAccepting(c, b.patient_type).catch(() => []);
  // Nabídka „poslat stejnou poptávku i dalším ordinacím v okolí“ – pacient vybírá sám, jedním klikem.
  const referredIds = referred?.ok ? ((await db().from('inquiry_referrals').select('clinic_id').eq('inquiry_id', row.id)).data ?? []).map((r: any) => r.clinic_id) : [];
  const copyTargets = await nearbyForCopy(c, b.patient_type, referredIds).catch(() => []);
  const altsShown = alts.filter((a) => !copyTargets.some((t) => t.url === a.url));
  const hyg = b.patient_type === 'hygiena';
  const altText = alts.length ? `\n\nPro jistotu – tyto ordinace ve vašem okolí podle nedávno ověřených informací berou nové pacienty:\n${altLines(alts)}` : '';
  const znpText = hyg ? '' : `\n\nKdyby vás ordinace nemohla přijmout: zubaře vám musí zajistit vaše zdravotní pojišťovna. Žádost za vás připravím a odešlu za 199 Kč: ${ZNP_URL()}`;
  await sendMail({
    to: mail,
    subject: `Poptávka odeslána: ${c.display_name}`,
    text: `Dobrý den,\n\nvaši poptávku pro ordinaci ${c.display_name} jsem přijal${sent ? ' a předal ji ordinaci' : (c.email ? ' a předám ji ordinaci' : ' a předám ji ordinaci, jakmile získám její kontakt')}. Ordinace se vám ozve na telefon ${phone} nebo e-mail. O přijetí rozhoduje vždy ordinace.\n\nPokud spěcháte, zkuste ordinaci zavolat přímo – kontakt najdete na ${siteUrl()}/zubar/${c.slug}${altText}${znpText}\n\nMartin Mucha\nzubnikliniky.cz`,
  });
  return json({
    ok: true,
    message: referred?.ok ? `Hotovo. Poptávku jsem předal také ordinacím v okolí, které berou nové pacienty: ${referred.clinics.join(', ')}. Potvrzení najdete v e-mailu.` : sent ? 'Hotovo, poptávku jsem poslal ordinaci. Potvrzení najdete v e-mailu.' : c.email ? 'Hotovo, poptávku jsem přijal a předám ji ordinaci. Potvrzení najdete v e-mailu.' : 'Hotovo, poptávku jsem přijal. Ordinace bohužel nemá zveřejněný e-mail – předám ji, jakmile kontakt získám. Potvrzení najdete v e-mailu.',
    more: copyTargets.length ? {
      inquiry: row.id, token: inquiryCopyToken(row.id), items: copyTargets,
      title: 'Chcete zvýšit šanci? Pošlu stejnou poptávku i dalším ordinacím v okolí',
      note: 'Vyberte ordinace, kterým mám předat stejné údaje a zprávu. Nic nemusíte vyplňovat znovu.',
    } : null,
    alternatives: altsShown.length ? { title: copyTargets.length ? 'Tyto ordinace v okolí podle nedávno ověřených informací také berou nové pacienty (poptávku jim předat neumím, zkuste zavolat)' : sent ? 'Pro jistotu: tyto ordinace v okolí podle nedávno ověřených informací berou nové pacienty' : 'Mezitím zkuste ordinace v okolí, které podle nedávno ověřených informací berou nové pacienty', items: altsShown } : null,
    cta: hyg ? null : { text: sent ? 'Ordinace vás nemůže přijmout? Zubaře vám musí zajistit pojišťovna – žádost za vás připravím a odešlu.' : 'Nechcete čekat? Zubaře vám musí zajistit pojišťovna – žádost za vás připravím a odešlu.', label: 'Zajistit zubaře přes pojišťovnu – 199 Kč', url: '/zubar-na-pojistovnu?utm_source=zubnikliniky&utm_medium=poptavka' + (sent ? '' : '-bez-kontaktu') },
  });
});
