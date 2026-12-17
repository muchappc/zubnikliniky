// Postupná rozesílka „ověřte prosím údaje“ ordinacím (bez nabídky – jen ověření veřejného profilu).
// Volá pg_cron v Supabase každou hodinu v pracovní dny 8–16 h; dávka roste podle počtu dní od spuštění.
// Odesílá se ze subdomény overeni.zubnikliniky.cz, aby případné stížnosti nepoškodily hlavní doménu.
import { db, sendMail, adminEmail, siteUrl, clinicLink, escapeHtml as h } from '../../../lib/server';
export const prerender = false;
const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';
const FROM = 'Martin Mucha – zubnikliniky.cz <martin@overeni.zubnikliniky.cz>';
const KRAJ_ORDER = ['Moravskoslezský kraj', 'Zlínský kraj', 'Olomoucký kraj']; // při stejné poptávce nejdřív region, kde mě znají
const DEMAND_DAYS = 60; // okno pro poptávky v okrese
const VIEWS_DAYS = 14; // okno pro zobrazení profilu

// Supabase vrací nejvýš 1000 řádků na dotaz – stránkovat, ať se dostane na všechny kandidáty.
async function fetchAll<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...(data ?? [])); if (!data || data.length < 1000) return all;
  }
}
const perRun = (day: number) => (day < 2 ? 5 : day < 4 ? 10 : day < 7 ? 15 : 25); // × 9 běhů denně

type C = { id: string; slug: string; display_name: string; street: string; city: string; email: string; accepts_new: string | null; kraj: string; okres?: string; categories?: string[] };
// Samostatná dentální hygiena (bez zubaře): odpovídají nejčastěji „bere“, proto mají vlastní text a přednost v pořadí.
export const isHyg = (c: C) => !!c.categories?.includes('dentalni-hygiena') && !c.categories.includes('zubar');

export function verifyMail(list: C[]) {
  const many = list.length > 1;
  const hyg = list.every(isHyg);
  const P = hyg ? 'klienty' : 'pacienty'; // hygiena má klienty
  const optout = clinicLink(list[0].id, 'stop');
  const label: Record<string, string> = { ano: `bere nové ${P}`, omezene: `bere nové ${P} omezeně`, ne: `nové ${P} nebere` };
  const block = (c: C) => ({
    t: `${c.display_name}, ${c.street}, ${c.city}\nProfil: ${siteUrl()}/zubar/${c.slug}\nAktuálně uvedeno: ${c.accepts_new ? label[c.accepts_new] : 'zatím neověřeno'}\n– Ano, beru nové ${P}: ${clinicLink(c.id, 'ano')}\n– Jen omezeně: ${clinicLink(c.id, 'omezene')}\n– Ne, teď neberu: ${clinicLink(c.id, 'ne')}`,
    h: `<div style="margin:0 0 16px;padding:12px 14px;background:#f2f8f8;border-radius:8px"><strong>${h(c.display_name)}</strong><br><span style="color:#4b6b72">${h(c.street)}, ${h(c.city)} · <a href="${siteUrl()}/zubar/${c.slug}" style="color:#034758">profil</a> · aktuálně: ${c.accepts_new ? label[c.accepts_new] : 'zatím neověřeno'}</span><br>
<a href="${h(clinicLink(c.id, 'ano'))}" style="display:inline-block;margin:8px 6px 0 0;padding:8px 14px;border-radius:999px;background:#034758;color:#fff;text-decoration:none;font-weight:600;font-size:14px">Ano, beru</a><a href="${h(clinicLink(c.id, 'omezene'))}" style="display:inline-block;margin:8px 6px 0 0;padding:8px 14px;border-radius:999px;border:1px solid #9fd8da;color:#034758;text-decoration:none;font-weight:600;font-size:14px">Jen omezeně</a><a href="${h(clinicLink(c.id, 'ne'))}" style="display:inline-block;margin:8px 6px 0 0;padding:8px 14px;border-radius:999px;border:1px solid #9fd8da;color:#034758;text-decoration:none;font-weight:600;font-size:14px">Ne, neberu</a></div>`,
  });
  const blocks = list.slice(0, 6).map(block);
  const intro = hyg
    ? `provozuji web zubnikliniky.cz – přehled zubních ordinací a dentálních hygienistek, kde lidé hledají, kdo má volnou kapacitu. ${many ? 'Vaše pracoviště tam jsou uvedena' : 'Vaše pracoviště tam je uvedeno'} podle veřejného Národního registru poskytovatelů zdravotních služeb.`
    : `provozuji web zubnikliniky.cz – přehled zubních ordinací, kde pacienti hledají, kdo bere nové pacienty. ${many ? 'Vaše ordinace tam jsou' : 'Vaše ordinace tam je'} uvedena podle veřejného Národního registru poskytovatelů zdravotních služeb.`;
  const ask = hyg
    ? `Řada lidí, kteří zatím nemůžou sehnat zubaře, chce mezitím aspoň na dentální hygienu – a u každého pracoviště je zajímá hlavně jedno: jestli bere nové klienty. Mohu vás poprosit o jedno kliknutí, aby u ${many ? 'vašich pracovišť' : 'vás'} byl správný údaj? Propíše se na ${many ? 'profily' : 'profil'} s dnešním datem.`
    : `Katalog denně navštěvují stovky lidí, kteří hledají zubaře – a u každé ordinace je nejvíc zajímá jedna informace: jestli bere nové pacienty. Mohu vás poprosit o jedno kliknutí, aby u ${many ? 'vašich ordinací' : 'vaší ordinace'} byl správný údaj? Propíše se na ${many ? 'profily' : 'profil'} s dnešním datem.`;
  const both = hyg
    ? 'Je to zdarma a pomůže to oběma stranám: pracoviště, která berou nové klienty, zobrazuji v přehledu dentální hygieny ve vašem městě na prvních místech – a když teď kapacitu nemáte, nebudou vám psát lidé, které stejně nemůžete přijmout.'
    : 'Je to zdarma a pomůže to oběma stranám: ordinace, které berou nové pacienty, zobrazuji v přehledu svého města na prvních místech – a když nové pacienty neberete, nebudou vám volat a psát lidé, které stejně nemůžete přijmout.';
  const foot = `Píšu vám jednou, kvůli správnosti údajů o ${hyg ? 'vašem pracovišti' : 'vaší ordinaci'}. Údaje zpracovávám z oprávněného zájmu na přesnosti adresáře, podrobnosti: ${siteUrl()}/soukromi. Pokud nechcete, abych vám ještě někdy psal: ${optout}`;
  const text = `Dobrý den,\n\n${intro}\n\n${ask}\n\n${blocks.map((b) => b.t).join('\n\n')}\n\n${both}\n\nKdyby na profilu bylo něco špatně, stačí odpovědět na tento e-mail.\n\nDěkuji\nMartin Mucha\nzubnikliniky.cz\n\n---\n${foot}`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#06303b;max-width:560px">
<p>Dobrý den,</p><p>${h(intro)}</p><p>${h(ask)}</p>${blocks.map((b) => b.h).join('')}
<p>${h(both)}</p>
<p>Kdyby na profilu bylo něco špatně, stačí <strong>odpovědět na tento e-mail</strong>.</p>
<p>Děkuji<br>Martin Mucha<br>zubnikliniky.cz</p>
<p style="margin-top:26px;padding-top:12px;border-top:1px solid #d5e4e5;font-size:12px;color:#6b8a90">Píšu vám jednou, kvůli správnosti údajů o ${hyg ? 'vašem pracovišti' : 'vaší ordinaci'}. Údaje zpracovávám z oprávněného zájmu na přesnosti adresáře (<a href="${siteUrl()}/soukromi" style="color:#6b8a90">zásady</a>). Nechcete, abych vám ještě někdy psal? <a href="${h(optout)}" style="color:#6b8a90">Odhlásit</a>.</p></div>`;
  const subject = many ? `Berete nové ${P}? (ověření údajů na zubnikliniky.cz)` : `${list[0].display_name} – berete nové ${P}?`;
  return { subject, text, html, headers: { 'List-Unsubscribe': `<${optout}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

export const GET = async ({ request }: { request: Request }) => {
  const auth = request.headers.get('authorization');
  if (![env('REBUILD_KEY'), env('CRON_SECRET')].some((k) => k && auth === `Bearer ${k}`)) return new Response('Unauthorized', { status: 401 });
  const sb = db();
  const test = new URL(request.url).searchParams.get('test');
  if (test) { // náhled: pošle ukázku správci, nic neoznačí
    const { data: c } = await sb.from('clinics').select('id, slug, display_name, street, city, email, accepts_new, kraj, categories').eq('slug', test).maybeSingle();
    if (!c) return new Response('not found', { status: 404 });
    const m = verifyMail([c as C]);
    const ok = await sendMail({ to: adminEmail(), from: FROM, replyTo: adminEmail()[0], ...m, subject: '[NÁHLED] ' + m.subject });
    return Response.json({ test: ok });
  }
  const { data: st } = await sb.from('site_state').select('verify_started_at, verify_paused').eq('id', 1).maybeSingle();
  if (!st?.verify_started_at || st.verify_paused) return Response.json({ skipped: 'paused' });
  const day = Math.floor((Date.now() - new Date(st.verify_started_at).getTime()) / 864e5);
  const n = perRun(day);
  // kandidáti seřazení podle poptávky: 1) ordinace, které už dostaly poptávku, 2) zobrazení profilu za 14 dní,
  // (hned po nich samostatné hygienistky – 78 % z nich bere), 3) počet poptávek v okrese za 60 dní, 4) kraj (KRAJ_ORDER). Pak seskupit podle e-mailu.
  const since = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  let cand: C[], inq: { clinic_id: string | null; created_at: string }[], views: { clinic_id: string; count: number }[];
  try {
    [cand, inq, views] = await Promise.all([
      fetchAll<C>((f, t) => sb.from('clinics')
        .select('id, slug, display_name, street, city, email, accepts_new, kraj, okres, categories')
        .eq('hidden', false).eq('premium', false).eq('inquiry_optout', false).neq('email', '')
        .is('verify_sent_at', null).is('mail_optout_at', null).not('accepts_new_by_clinic', 'is', true)
        .order('id').range(f, t)),
      fetchAll<{ clinic_id: string | null; created_at: string }>((f, t) => sb.from('inquiries').select('clinic_id, created_at').order('id').range(f, t)),
      fetchAll<{ clinic_id: string; count: number }>((f, t) => sb.from('clinic_stats').select('clinic_id, count')
        .eq('kind', 'view').gte('day', since(VIEWS_DAYS).slice(0, 10)).order('clinic_id').order('day').range(f, t)),
    ]);
  } catch (e) { return new Response((e as Error).message, { status: 500 }); }
  const asked = new Set(inq.map((r) => r.clinic_id).filter(Boolean) as string[]);
  const viewsBy = new Map<string, number>();
  for (const r of views) viewsBy.set(r.clinic_id, (viewsBy.get(r.clinic_id) ?? 0) + r.count);
  // okres poptávky dohledat i u ordinací, které už mezi kandidáty nejsou (ověřené, prémiové…)
  const recentIds = [...new Set(inq.filter((r) => r.clinic_id && r.created_at >= since(DEMAND_DAYS)).map((r) => r.clinic_id as string))];
  const okresOf = new Map<string, string>();
  for (let i = 0; i < recentIds.length; i += 200) {
    const { data } = await sb.from('clinics').select('id, okres').in('id', recentIds.slice(i, i + 200));
    for (const r of data ?? []) okresOf.set(r.id, r.okres ?? '');
  }
  const demandOkres = new Map<string, number>();
  for (const r of inq) {
    const o = r.clinic_id && r.created_at >= since(DEMAND_DAYS) ? okresOf.get(r.clinic_id) : '';
    if (o) demandOkres.set(o, (demandOkres.get(o) ?? 0) + 1);
  }
  const rank = (k: string) => { const i = KRAJ_ORDER.indexOf(k); return i < 0 ? 99 : i; };
  const key = (c: C) => [asked.has(c.id) ? 0 : 1, isHyg(c) ? 0 : 1, -(viewsBy.get(c.id) ?? 0), -(demandOkres.get(c.okres ?? '') ?? 0), rank(c.kraj)];
  const cmp = (a: C, b: C) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const groups = new Map<string, C[]>();
  for (const c of cand.sort(cmp)) {
    const key = c.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(c);
  }
  // vynechat adresy, na které už šel ověřovací e-mail (jiná pobočka) nebo se odhlásily
  const keys = [...groups.keys()];
  const { data: done } = await sb.from('clinics').select('email').in('email', keys.slice(0, 500)).or('verify_sent_at.not.is.null,mail_optout_at.not.is.null');
  const skip = new Set((done ?? []).map((r: any) => r.email.trim().toLowerCase()));
  const sent: string[] = [];
  for (const [mail, list] of groups) {
    if (sent.length >= n) break;
    if (skip.has(mail)) { await sb.from('clinics').update({ verify_sent_at: new Date().toISOString() }).in('id', list.map((c) => c.id)); continue; }
    const m = verifyMail(list);
    const ok = await sendMail({ to: mail, from: FROM, replyTo: adminEmail()[0], ...m });
    await sb.from('clinics').update({ verify_sent_at: new Date().toISOString() }).in('id', list.map((c) => c.id));
    if (ok) sent.push(`${list[0].display_name} (${list[0].city})${list.length > 1 ? ` +${list.length - 1}` : ''} – ${mail}`);
  }
  return Response.json({ day, perRun: n, sent });
};
