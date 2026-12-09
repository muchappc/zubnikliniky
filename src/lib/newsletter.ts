// Odběr měsíčního přehledu pro ordinace (tabulka clinic_newsletter, viz supabase/newsletter.sql).
import { db, sendMail, siteUrl, token, escapeHtml as h } from './server';

export const NEWS_PAGE = '/pro-zubare/novinky';
export const newsConfirmUrl = (t: string) => `${siteUrl()}${NEWS_PAGE}/potvrzeni?t=${encodeURIComponent(t)}`;
export const newsUnsubUrl = (t: string) => `${siteUrl()}${NEWS_PAGE}/odhlasit?t=${encodeURIComponent(t)}`;

// Odkaz na přihlášení s předvyplněnou ordinací a okresem (do e-mailů ordinacím).
export function newsSignupUrl(c?: { display_name?: string | null; okres?: string | null }, source = '') {
  const p = new URLSearchParams();
  if (c?.okres) p.set('okres', c.okres);
  if (c?.display_name) p.set('ordinace', c.display_name);
  if (source) p.set('z', source);
  const q = p.toString();
  return `${siteUrl()}${NEWS_PAGE}${q ? '?' + q : ''}`;
}

// Jednořádková pozvánka do patičky e-mailů ordinacím.
export const newsInviteText = (url: string) => `Zdarma jednou měsíčně: kolik pacientů hledá zubaře ve vašem okrese – ${url}`;
export const newsInviteHtml = (url: string) =>
  `<p style="margin:18px 0 0;padding:10px 14px;background:#f2f8f8;border-radius:8px;font-size:14px"><strong>Kolik pacientů hledá zubaře ve vašem okrese?</strong> Jednou měsíčně vám pošlu krátký přehled zdarma. <a href="${h(url)}" style="color:#034758">Chci přehled →</a></p>`;

type Sub = {
  email: string; clinicId?: string | null; clinicName?: string | null; okres?: string | null; kraj?: string | null;
  source: string; confirmed?: boolean; ipHash?: string | null;
};
export type SubResult = 'subscribed' | 'already' | 'confirm_sent' | 'confirm_pending';

export async function subscribeClinicNews(s: Sub): Promise<SubResult> {
  const sb = db();
  const mail = s.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const details = {
    ...(s.clinicId ? { clinic_id: s.clinicId } : {}),
    ...(s.clinicName ? { clinic_name: s.clinicName.slice(0, 200) } : {}),
    ...(s.okres ? { okres: s.okres.slice(0, 80) } : {}),
    ...(s.kraj ? { kraj: s.kraj.slice(0, 80) } : {}),
  };
  const { data: row } = await sb.from('clinic_newsletter').select('id, token, confirmed_at, unsubscribed_at, confirm_sent_at').eq('email', mail).maybeSingle();

  if (row) {
    const active = row.confirmed_at && !row.unsubscribed_at;
    if (active) { await sb.from('clinic_newsletter').update(details).eq('id', row.id); return 'already'; }
    if (s.confirmed) {
      await sb.from('clinic_newsletter').update({ ...details, source: s.source, confirmed_at: now, unsubscribed_at: null }).eq('id', row.id);
      await newsWelcome(mail, row.token);
      return 'subscribed';
    }
    // znovu poslat potvrzení nejvýš jednou za 10 minut
    if (row.confirm_sent_at && Date.now() - new Date(row.confirm_sent_at).getTime() < 10 * 60e3) return 'confirm_pending';
    await sb.from('clinic_newsletter').update({ ...details, source: s.source, confirm_sent_at: now }).eq('id', row.id);
    await confirmMail(mail, row.token);
    return 'confirm_sent';
  }

  const t = token();
  const { error } = await sb.from('clinic_newsletter').insert({
    email: mail, ...details, source: s.source, token: t, ip_hash: s.ipHash ?? null,
    ...(s.confirmed ? { confirmed_at: now } : { confirm_sent_at: now }),
  });
  if (error) throw error;
  if (s.confirmed) { await newsWelcome(mail, t); return 'subscribed'; }
  await confirmMail(mail, t);
  return 'confirm_sent';
}

async function confirmMail(to: string, t: string) {
  const url = newsConfirmUrl(t);
  const text = `Dobrý den,

děkuji za zájem o měsíční přehled pro zubní ordinace ze zubnikliniky.cz. Odběr prosím potvrďte kliknutím:

${url}

Bez potvrzení vám nic posílat nebudu. Pokud jste o přehled nežádali, e-mail stačí ignorovat.

Martin Mucha
zubnikliniky.cz`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#06303b;max-width:560px">
<p>Dobrý den,</p>
<p>děkuji za zájem o měsíční přehled pro zubní ordinace ze zubnikliniky.cz. Odběr prosím potvrďte kliknutím:</p>
<p><a href="${h(url)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#034758;color:#fff;text-decoration:none;font-weight:600">Ano, chci přehled</a></p>
<p>Bez potvrzení vám nic posílat nebudu. Pokud jste o přehled nežádali, e-mail stačí ignorovat.</p>
<p>Martin Mucha<br>zubnikliniky.cz</p></div>`;
  return sendMail({ to, subject: 'Potvrďte prosím odběr přehledu pro ordinace', text, html });
}

export async function newsWelcome(to: string, t: string) {
  const unsub = newsUnsubUrl(t);
  const text = `Dobrý den,

odběr je potvrzený. Jednou měsíčně vám pošlu krátký přehled: kolik pacientů hledá zubaře ve vašem okrese, nově otevřené ordinace v okolí, souhrn zubařské inzerce a stručné novinky z oboru.

Kdybyste chtěli v přehledu něco dalšího, stačí odpovědět na tento e-mail.

Martin Mucha
zubnikliniky.cz

---
Odhlásit se můžete kdykoli: ${unsub}`;
  return sendMail({ to, subject: 'Odběr přehledu pro ordinace je potvrzený', text, headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
}
