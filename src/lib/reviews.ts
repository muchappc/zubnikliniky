// Upozornění ordinaci na novou zveřejněnou recenzi (servisní e-mail bez nabídky).
// Obsahuje odkaz na odpověď (zveřejní se pod recenzí) a – pokud ordinace ještě stav nepotvrdila – tlačítka beru / neberu.
import { db, sendMail, adminEmail, siteUrl, clinicLink, reviewReplyLink, escapeHtml as h } from './server';

const FROM = 'Martin Mucha – zubnikliniky.cz <martin@overeni.zubnikliniky.cz>';
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

type Clinic = { id: string; slug: string; display_name: string; city: string; email: string | null; hidden: boolean; mail_optout_at: string | null; accepts_new: string | null; accepts_new_by_clinic: boolean | null; categories: string[] | null };
type Review = { id: string; clinic_id: string; author_name: string; rating: number; text: string; status: string; clinic_reply: string | null };

export function reviewMail(r: Review, c: Clinic) {
  const hyg = !!c.categories?.includes('dentalni-hygiena') && !c.categories.includes('zubar');
  const P = hyg ? 'klienty' : 'pacienty';
  const reply = reviewReplyLink(r.id);
  const profile = `${siteUrl()}/zubar/${c.slug}#recenze`;
  const optout = clinicLink(c.id, 'stop');
  const askStatus = !c.accepts_new_by_clinic;
  const quote = r.text.length > 600 ? r.text.slice(0, 600).trimEnd() + '…' : r.text;
  const statusT = askStatus ? `\n\nA jedna drobnost: u vaší ordinace zatím nemám potvrzeno, jestli berete nové ${P} (lidé, kteří čtou recenze, se ptají hlavně na to). Stačí jedno kliknutí:\n– Ano, beru nové ${P}: ${clinicLink(c.id, 'ano')}\n– Jen omezeně: ${clinicLink(c.id, 'omezene')}\n– Ne, teď neberu: ${clinicLink(c.id, 'ne')}` : '';
  const foot = `Tento e-mail vám posílám, protože se recenze týká vaší ordinace v katalogu zubnikliniky.cz. Podrobnosti o zpracování údajů: ${siteUrl()}/soukromi. Pokud nechcete, abych vám ještě někdy psal: ${optout}`;
  const text = `Dobrý den,\n\nna zubnikliniky.cz se objevila nová recenze ordinace ${c.display_name} (${c.city}). Pacient ji potvrdil ze svého e-mailu a je zveřejněná na profilu:\n\n${stars(r.rating)} – ${r.author_name}\n„${quote}“\n\nProfil: ${profile}\n\nPokud chcete, můžete na recenzi veřejně odpovědět – odpověď zobrazím přímo pod ní (lze ji později upravit stejným odkazem):\n${reply}${statusT}\n\nKdyby s recenzí bylo něco v nepořádku (není od vašeho pacienta, obsahuje osobní údaje…), stačí odpovědět na tento e-mail.\n\nDěkuji\nMartin Mucha\nzubnikliniky.cz\n\n---\n${foot}`;
  const btn = (href: string, label: string, primary = false) => `<a href="${h(href)}" style="display:inline-block;margin:8px 6px 0 0;padding:8px 14px;border-radius:4px;${primary ? 'background:#034758;color:#fff;' : 'border:1px solid #9fd8da;color:#034758;'}text-decoration:none;font-weight:600;font-size:14px">${label}</a>`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#06303b;max-width:560px">
<p>Dobrý den,</p>
<p>na zubnikliniky.cz se objevila nová recenze ordinace <strong>${h(c.display_name)}</strong> (${h(c.city)}). Pacient ji potvrdil ze svého e-mailu a je zveřejněná na <a href="${h(profile)}" style="color:#034758">profilu</a>:</p>
<div style="margin:0 0 16px;padding:12px 14px;background:#f2f8f8;border-radius:8px"><span style="color:#b7791f;font-size:17px">${stars(r.rating)}</span> <strong>${h(r.author_name)}</strong><br>„${h(quote)}“</div>
<p>Pokud chcete, můžete na recenzi veřejně odpovědět – odpověď zobrazím přímo pod ní a později ji můžete upravit stejným odkazem.</p>
<p>${btn(reply, r.clinic_reply ? 'Upravit odpověď' : 'Odpovědět na recenzi', true)}</p>
${askStatus ? `<p style="margin-top:22px">A jedna drobnost: u vaší ordinace zatím nemám potvrzeno, jestli berete nové ${P} (lidé, kteří čtou recenze, se ptají hlavně na to). Stačí jedno kliknutí:</p>
<p>${btn(clinicLink(c.id, 'ano'), 'Ano, beru')}${btn(clinicLink(c.id, 'omezene'), 'Jen omezeně')}${btn(clinicLink(c.id, 'ne'), 'Ne, neberu')}</p>` : ''}
<p>Kdyby s recenzí bylo něco v nepořádku (není od vašeho pacienta, obsahuje osobní údaje…), stačí <strong>odpovědět na tento e-mail</strong>.</p>
<p>Děkuji<br>Martin Mucha<br>zubnikliniky.cz</p>
<p style="margin-top:26px;padding-top:12px;border-top:1px solid #d5e4e5;font-size:12px;color:#6b8a90">Tento e-mail vám posílám, protože se recenze týká vaší ordinace v katalogu zubnikliniky.cz (<a href="${siteUrl()}/soukromi" style="color:#6b8a90">zásady</a>). Nechcete, abych vám ještě někdy psal? <a href="${h(optout)}" style="color:#6b8a90">Odhlásit</a>.</p></div>`;
  return { subject: `Nová recenze: ${c.display_name} (${r.rating}★)`, text, html, headers: { 'List-Unsubscribe': `<${optout}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

async function load(reviewId: string) {
  const { data: r } = await db().from('reviews').select('id, clinic_id, author_name, rating, text, status, clinic_reply').eq('id', reviewId).maybeSingle();
  if (!r) return null;
  const { data: c } = await db().from('clinics').select('id, slug, display_name, city, email, hidden, mail_optout_at, accepts_new, accepts_new_by_clinic, categories').eq('id', r.clinic_id).maybeSingle();
  return c ? { r: r as Review, c: c as Clinic } : null;
}

// Pošle ordinaci upozornění (jen jednou na recenzi). Vrací důvod, proč neodešlo, nebo 'sent'.
export async function notifyClinicOfReview(reviewId: string, opts: { previewTo?: string[] } = {}) {
  const x = await load(reviewId);
  if (!x) return 'not-found';
  const { r, c } = x;
  const m = reviewMail(r, c);
  if (opts.previewTo) {
    const ok = await sendMail({ to: opts.previewTo, from: FROM, replyTo: adminEmail()[0], ...m, subject: '[NÁHLED] ' + m.subject });
    return ok ? 'preview-sent' : 'mail-failed';
  }
  const to = (c.email ?? '').trim().toLowerCase();
  if (r.status !== 'published') return 'not-published';
  if (c.hidden || c.mail_optout_at) return 'optout';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return 'no-email';
  // nejdřív „zamknout“ (ať se při souběhu nepošle dvakrát), při chybě odeslání zámek vrátit
  const now = new Date().toISOString();
  const { data: claimed, error } = await db().from('reviews').update({ clinic_notified_at: now }).eq('id', r.id).is('clinic_notified_at', null).select('id');
  if (error) { console.error('[review-notify] chybí sloupec clinic_notified_at? Spusťte supabase/review-notify.sql', error.message); return 'db-error'; }
  if (!claimed?.length) return 'already-sent';
  const ok = await sendMail({ to, from: FROM, replyTo: adminEmail()[0], ...m });
  if (!ok) { await db().from('reviews').update({ clinic_notified_at: null }).eq('id', r.id); return 'mail-failed'; }
  return 'sent';
}

// Doplnění: zveřejněné recenze, ke kterým upozornění ještě neodešlo (dosavadní recenze, nebo když e-mail selhal).
// Volá hodinový cron (/api/cron/rebuild). Jen recenze ověřené od 1. 12. 2026 a nejvýš 30 dní staré, max. 10 za běh.
// Dentics: upozornění na recenze z doby před nasazením (21. 12. 2026) neposílat – rozhodnutí správce; na nové ano.
const SKIP_BEFORE: Record<string, string> = { 'b5cab8cd-5e20-4ab4-b586-e5b06882a7a6': '2026-12-21' }; // DENTICS DR. BARAN, Ostrava
export async function notifyPendingReviews() {
  const since = new Date(Math.max(Date.parse('2026-12-01'), Date.now() - 30 * 864e5)).toISOString();
  const { data, error } = await db().from('reviews').select('id, clinic_id, verified_at')
    .eq('status', 'published').is('clinic_notified_at', null).gte('verified_at', since).order('verified_at').limit(20);
  if (error) return { error: error.message };
  const out: Record<string, string> = {};
  for (const r of (data ?? []).filter((r) => !(SKIP_BEFORE[r.clinic_id] && r.verified_at < SKIP_BEFORE[r.clinic_id])).slice(0, 10))
    out[r.id] = await notifyClinicOfReview(r.id).catch((e) => 'error: ' + (e as Error).message);
  return out;
}
