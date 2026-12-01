import type { APIRoute } from 'astro';
import { requireAdmin, db, sendMail, json, siteUrl, adminEmail, HttpError } from '../../../lib/server';
import { slugify } from '../../../lib/taxonomy.mjs';
export const prerender = false;

// Pacientovi napíše, že ordinace nemá kontakt a poptávku nelze předat; nabídne alternativy a poptávku označí jako vyřízenou.
export const POST: APIRoute = async ({ request }) => {
  try {
    await requireAdmin(request);
    const { inquiry_id, city_slug } = await request.json().catch(() => ({}));
    const { data: q } = await db().from('inquiries').select('*').eq('id', inquiry_id ?? '').maybeSingle();
    if (!q) throw new HttpError(404, 'Poptávka nenalezena.');
    const { data: c } = await db().from('clinics').select('display_name, city').eq('id', q.clinic_id).maybeSingle();
    if (!c) throw new HttpError(404, 'Ordinace nenalezena.');
    const cityUrl = `${siteUrl()}/mesto/${city_slug || slugify(c.city)}`;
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
    const ok = await sendMail({ to: q.email, replyTo: adminEmail()[0], subject: `Vaše poptávka – ${c.display_name}`, text });
    if (!ok) throw new HttpError(500, 'E-mail se nepodařilo odeslat.');
    await db().from('inquiries').update({ status: 'done', handled_at: new Date().toISOString() }).eq('clinic_id', q.clinic_id).eq('email', q.email).is('forwarded_to', null);
    return json({ ok: true, message: `Napsáno pacientovi ${q.email}` });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Chyba serveru.' }, 500);
  }
};
