import { handler, json, db, getClinic, str, email, hash, sendMail, adminEmail, siteUrl, clinicLink, HttpError } from '../../lib/server';
import { INSURER_BY_CODE } from '../../lib/taxonomy.mjs';
export const prerender = false;

const TYPES: Record<string, string> = {
  'novy-dospely': 'Registrace nového pacienta (dospělý)', 'novy-dite': 'Registrace dítěte',
  jednorazove: 'Jednorázové ošetření / bolest', hygiena: 'Dentální hygiena', jine: 'Jiné',
};
const SHORT: Record<string, string> = {
  'novy-dospely': 'registrace (dospělý)', 'novy-dite': 'registrace dítěte',
  jednorazove: 'jednorázové ošetření', hygiena: 'dentální hygiena', jine: 'dotaz',
};

// E-mail ordinaci s poptávkou, tlačítky pro potvrzení stavu a možností odhlášení.
export function clinicMail(c: { id: string; slug: string; display_name: string }, p: { name: string; phone: string; mail: string; typeKey: string; ins: string; message: string }) {
  const type = TYPES[p.typeKey] ?? 'Jiné';
  const insShort = p.ins.split(' (')[0];
  return {
    subject: `Nový pacient: ${SHORT[p.typeKey] ?? 'dotaz'}${insShort && !insShort.startsWith('neuvedeno') ? ', ' + insShort : ''} – ${p.name}`,
    text: `Dobrý den,

přes web zubnikliniky.cz vás kontaktoval pacient, který hledá zubaře. Předávám vám jeho poptávku:

Jméno: ${p.name}
Telefon: ${p.phone}
E-mail: ${p.mail}
Zájem o: ${type}
Pojišťovna: ${p.ins}
Zpráva: ${p.message || '(bez zprávy)'}

Pacientovi můžete odpovědět přímo na tento e-mail – odpověď půjde rovnou jemu. Nebo mu zavolejte.

BERETE TEĎ NOVÉ PACIENTY?
Stačí kliknout, údaj se propíše na váš profil a podle něj vás budou pacienti kontaktovat:

Ano, beru: ${clinicLink(c.id, 'ano')}
Jen omezeně: ${clinicLink(c.id, 'omezene')}
Ne, neberu: ${clinicLink(c.id, 'ne')}

Pokud nové pacienty nepřijímáte, budu rád, když to pacientovi krátce napíšete, ať zbytečně nečeká.

S pozdravem
zubnikliniky.cz – Martin Mucha
přehled zubních ordinací v ČR

---
Tento e-mail jste dostali, protože pacient vyplnil poptávku na profilu vaší ordinace (${siteUrl()}/zubar/${c.slug}) a souhlasil s předáním svých údajů.
Údaje o ordinaci si můžete zdarma upravit: ${siteUrl()}/pro-zubare?ordinace=${encodeURIComponent(c.slug)}#formular
Nechcete poptávky z webu dostávat? ${clinicLink(c.id, 'odhlasit')}`,
  };
}

export const POST = handler(async (b, { ip }) => {
  const c = await getClinic(b.clinic_id);
  const name = str(b.name, { min: 3, max: 100, name: 'Jméno' });
  const phone = str(b.phone, { min: 9, max: 30, name: 'Telefon' });
  const mail = email(b.email);
  const message = str(b.message, { max: 2000, name: 'Zpráva' });
  const type = TYPES[b.patient_type] ?? 'Jiné';
  const ins = INSURER_BY_CODE[b.insurer] ? `${INSURER_BY_CODE[b.insurer].short} (${b.insurer})` : 'neuvedeno / samoplátce';
  if (!b.consent) throw new HttpError(400, 'Pro odeslání potřebujeme váš souhlas s předáním údajů ordinaci.');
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
    sent = await sendMail({ to: target, replyTo: mail, subject: m.subject, text: m.text });
  }
  const { error } = await db().from('inquiries').insert({
    clinic_id: c.id, name, phone, email: mail, insurer: b.insurer || null, patient_type: b.patient_type, message,
    forwarded_to: sent ? target : null, status: sent ? 'forwarded' : 'new', ip_hash: ih,
  });
  if (error) throw error;
  await db().rpc('track_event', { p_clinic: c.id, p_kind: 'inquiry' });

  const tag = sent ? `[odesláno ordinaci${c.premium ? ', prémium' : ''}]` : c.email && c.inquiry_optout ? '[PŘEDAT – ordinace se odhlásila]' : c.email ? '[PŘEDAT – e-mail se nepodařilo odeslat]' : '[PŘEDAT – ordinace nemá e-mail]';
  if (adminEmail().length) await sendMail({ to: adminEmail(), replyTo: mail, subject: `${tag} Poptávka – ${c.display_name}`, text: body + (sent ? `\n\nOdesláno na: ${target}` : '') });
  await sendMail({
    to: mail,
    subject: `Poptávka odeslána: ${c.display_name}`,
    text: `Dobrý den,\n\nvaši poptávku pro ordinaci ${c.display_name} jsme přijali${sent ? ' a předali ji ordinaci' : ' a předáme ji ordinaci'}. Ordinace se vám ozve na telefon ${phone} nebo e-mail. O přijetí rozhoduje vždy ordinace.\n\nPokud spěcháte, zkuste ordinaci zavolat přímo – kontakt najdete na ${siteUrl()}/zubar/${c.slug}\n\nzubnikliniky.cz`,
  });
  return json({ ok: true, message: sent ? 'Hotovo, poptávku jsme poslali ordinaci. Potvrzení najdete v e-mailu.' : 'Hotovo, poptávku jsme přijali a předáme ji ordinaci. Potvrzení najdete v e-mailu.' });
});
