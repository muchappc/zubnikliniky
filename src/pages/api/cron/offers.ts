// Nabídka ordinacím, které o ni samy požádaly (zaškrtávátko na stránce potvrzení stavu).
// Bez souhlasu se nic neposílá (zákon 480/2004 Sb., § 7). Jednou na ordinaci.
// Spouští Vercel Cron (vercel.json) s hlavičkou Authorization: Bearer <CRON_SECRET>.
import { db, sendMail, adminEmail, siteUrl, escapeHtml as h } from '../../../lib/server';
import { newsSignupUrl, newsInviteText, newsInviteHtml } from '../../../lib/newsletter';
export const prerender = false;

const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';
const DELAY_DAYS = 0, MAX_AGE_DAYS = 30, LIMIT = 20;
const day = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

export function offerMail(c: any, views: number, inquiries: number) {
  const profile = `${siteUrl()}/zubar/${c.slug}`;
  const news = newsSignupUrl(c, 'nabidka');
  const wantsPatients = c.accepts_new === 'ano' || c.accepts_new === 'omezene';
  const items: [string, string][] = [];
  items.push(wantsPatients
    ? ['Reklama na Facebooku, Instagramu a Googlu', `Volné termíny zaplním cílenou reklamou ve vašem okolí. Soukromé klinice v Ostravě jsem tak za tři týdny přivedl přes 100 poptávek: ${siteUrl()}/pro-zubare/pripadova-studie`]
    : ['Reklama na hygienu a placené ošetření', 'I plná ordinace mívá volné termíny na dentální hygienu, bělení nebo estetiku. Ty umím zaplnit cílenou reklamou ve vašem okolí.']);
  items.push(['Prémiový profil', `Telefon, e-mail a web přímo v profilu, fotky ordinace, popis a poptávky rovnou do vašeho e-mailu. Profil je pak v seznamech výš: ${siteUrl()}/pro-zubare#profily`]);
  if (!c.web) items.push(['Web pro vaši ordinaci', 'Vidím, že ordinace zatím nemá web. Udělám vám jednoduchý a rychlý web s ordinačními hodinami, pojišťovnami a objednáním – tak, aby vás pacienti našli i na Googlu.']);
  const stats = views > 0 ? `Za posledních 30 dní si váš profil na zubnikliniky.cz prohlédlo ${views} lidí${inquiries ? ` a ${inquiries} z nich vám poslalo poptávku` : ''}. ` : '';
  const text = `Dobrý den,

děkuji, že jste potvrdili, jak to máte s příjmem nových pacientů – údaj je už na vašem profilu: ${profile}

${stats}Dělám jen pro zubní ordinace a lidi, kteří hledají zubaře, už mám: spravuji facebookové skupiny „Hledám zubaře“ ve všech krajích (ta ostravská má přes 34 000 členů) a web zubnikliniky.cz. Kdybyste chtěli, aby vás pacienti našli snáz, můžu vám pomoct:

${items.map(([t, d]) => `• ${t} – ${d}`).join('\n\n')}

Stačí odpovědět na tento e-mail, co by vás zajímalo, a ozvu se.

S pozdravem
Martin Mucha
zubnikliniky.cz

${newsInviteText(news)}

---
Nabídku posílám, protože jste o ni požádali při potvrzení údajů. Posílám ji jen jednou.`;
  const link = (s: string) => h(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#034758">$1</a>');
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#06303b;max-width:560px">
<p>Dobrý den,</p>
<p>děkuji, že jste potvrdili, jak to máte s příjmem nových pacientů – údaj je už na <a href="${h(profile)}" style="color:#034758">vašem profilu</a>.</p>
${stats ? `<p>${h(stats)}</p>` : ''}
<p>Dělám jen pro zubní ordinace a lidi, kteří hledají zubaře, už mám: spravuji facebookové skupiny „Hledám zubaře“ ve všech krajích (ta ostravská má přes 34 000 členů) a web zubnikliniky.cz. Kdybyste chtěli, aby vás pacienti našli snáz, můžu vám pomoct:</p>
${items.map(([t, d]) => `<p style="margin:0 0 12px;padding:10px 14px;background:#f2f8f8;border-radius:8px"><strong>${h(t)}</strong><br>${link(d)}</p>`).join('')}
<p>Stačí <strong>odpovědět na tento e-mail</strong>, co by vás zajímalo, a ozvu se.</p>
<p>S pozdravem<br>Martin Mucha<br>zubnikliniky.cz</p>
${newsInviteHtml(news)}
<p style="margin-top:26px;padding-top:12px;border-top:1px solid #d5e4e5;font-size:12px;color:#6b8a90">Nabídku posílám, protože jste o ni požádali při potvrzení údajů. Posílám ji jen jednou.</p>
</div>`;
  return { subject: `${c.display_name} – váš profil na zubnikliniky.cz`, text, html };
}

export const GET = async ({ request }: { request: Request }) => {
  const secret = env('CRON_SECRET');
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
  const sb = db();
  const { data: list, error } = await sb.from('clinics')
    .select('id, slug, display_name, city, okres, email, web, accepts_new')
    .eq('accepts_new_by_clinic', true).eq('premium', false).eq('inquiry_optout', false).eq('hidden', false)
    .is('offer_sent_at', null).is('mail_optout_at', null).not('offer_consent_at', 'is', null).neq('email', '')
    .lte('accepts_new_checked_at', day(DELAY_DAYS)).gte('accepts_new_checked_at', day(MAX_AGE_DAYS))
    .limit(LIMIT);
  if (error) return new Response(error.message, { status: 500 });
  const sent: string[] = [];
  for (const c of list ?? []) {
    const { count: claims } = await sb.from('claims').select('id', { count: 'exact', head: true }).eq('clinic_id', c.id);
    if (claims) { await sb.from('clinics').update({ offer_sent_at: new Date().toISOString() }).eq('id', c.id); continue; } // o nabídku už požádali
    const { data: st } = await sb.from('clinic_stats').select('kind, count').eq('clinic_id', c.id).gte('day', day(30));
    const sum = (k: string) => (st ?? []).filter((r: any) => r.kind === k).reduce((s: number, r: any) => s + r.count, 0);
    const m = offerMail(c, sum('view'), sum('inquiry'));
    if (await sendMail({ to: c.email, replyTo: adminEmail()[0], ...m })) {
      await sb.from('clinics').update({ offer_sent_at: new Date().toISOString() }).eq('id', c.id);
      sent.push(`${c.display_name}, ${c.city} – ${c.email}`);
    }
  }
  if (sent.length && adminEmail().length) await sendMail({ to: adminEmail(), subject: `[nabídka odeslána] ${sent.length} ordinacím`, text: `Navazující nabídku jsem dnes poslal těmto ordinacím (odpovědi přijdou sem):\n\n${sent.join('\n')}` });
  return new Response(JSON.stringify({ sent }), { headers: { 'content-type': 'application/json' } });
};
