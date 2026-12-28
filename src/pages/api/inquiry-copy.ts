// Pacient po odeslání poptávky vybere další ordinace v okolí, kterým mám poslat stejnou poptávku.
// Bez přepisování formuláře: údaje beru z původní poptávky (podepsaný odkaz z odpovědi /api/inquiry).
// Cílové ordinace musí patřit mezi ty, které jsem pacientovi sám nabídl (nearbyForCopy) – nelze poslat komukoli.
import { handler, json, db, sendMail, adminEmail, siteUrl, HttpError, verifyInquiryCopy } from '../../lib/server';
import { INSURER_BY_CODE } from '../../lib/taxonomy.mjs';
import { nearbyForCopy } from '../../lib/inquiries';
import { clinicMail } from './inquiry';
export const prerender = false;

const MAX_AGE_H = 6;

export const POST = handler(async (b) => {
  if (!verifyInquiryCopy(b.inquiry, b.token)) throw new HttpError(403, 'Odkaz pro odeslání dalším ordinacím neplatí. Pošlete prosím poptávku znovu z profilu ordinace.');
  const ids = ([] as unknown[]).concat(b.clinic_ids ?? []).filter((x): x is string => typeof x === 'string');
  if (!ids.length) throw new HttpError(400, 'Vyberte prosím aspoň jednu ordinaci.');

  const { data: q } = await db().from('inquiries').select('*').eq('id', b.inquiry).maybeSingle();
  if (!q || q.copy_of) throw new HttpError(404, 'Poptávku jsem nenašel.');
  if (Date.now() - new Date(q.created_at).getTime() > MAX_AGE_H * 3600e3) throw new HttpError(410, 'Nabídka vypršela. Pošlete prosím poptávku znovu z profilu ordinace.');
  const { count } = await db().from('inquiries').select('id', { count: 'exact', head: true }).eq('copy_of', q.id);
  if ((count ?? 0) > 0) throw new HttpError(409, 'Tuto poptávku jsem dalším ordinacím už poslal.');

  const { data: orig } = await db().from('clinics').select('id, display_name, lat, lng, categories').eq('id', q.clinic_id).maybeSingle();
  if (!orig) throw new HttpError(404, 'Ordinaci jsem nenašel.');
  const referred = ((await db().from('inquiry_referrals').select('clinic_id').eq('inquiry_id', q.id)).data ?? []).map((r: any) => r.clinic_id);
  const offered = await nearbyForCopy(orig, q.patient_type, referred, 12); // širší okruh, ať drobná změna pořadí nevadí
  const chosen = offered.filter((t) => ids.includes(t.id));
  if (!chosen.length) throw new HttpError(400, 'Vybrané ordinace už nejsou k dispozici. Zkuste to prosím z profilu ordinace.');

  const { data: targets } = await db().from('clinics').select('id, slug, display_name, city, email').in('id', chosen.map((t) => t.id));
  const ins = INSURER_BY_CODE[q.insurer] ? `${INSURER_BY_CODE[q.insurer].short} (${q.insurer})` : 'neuvedeno / samoplátce';
  const done: { name: string; city: string; km: number; slug: string }[] = [];
  for (const t of chosen) {
    const c = (targets ?? []).find((x: any) => x.id === t.id);
    if (!c?.email) continue;
    const m = clinicMail(c, { name: q.name, phone: q.phone, mail: q.email, typeKey: q.patient_type, ins, message: q.message ?? '', copy: true });
    if (!(await sendMail({ to: c.email, replyTo: q.email, ...m }))) continue;
    const { error } = await db().from('inquiries').insert({
      clinic_id: c.id, name: q.name, phone: q.phone, email: q.email, insurer: q.insurer, patient_type: q.patient_type, message: q.message,
      forwarded_to: c.email, status: 'forwarded', ip_hash: q.ip_hash, referral_ok: false, copy_of: q.id,
    });
    if (error) console.error(error);
    await db().rpc('track_event', { p_clinic: c.id, p_kind: 'inquiry' });
    done.push({ name: c.display_name, city: c.city, km: t.km, slug: c.slug });
  }
  if (!done.length) throw new HttpError(502, 'Poptávku se teď nepodařilo odeslat. Zkuste to prosím za chvíli znovu.');

  const list = done.map((d) => `• ${d.name}, ${d.city} (${d.km} km): ${siteUrl()}/zubar/${d.slug}`).join('\n');
  await sendMail({
    to: q.email, replyTo: adminEmail()[0], subject: `Poptávku jsem poslal ${done.length === 1 ? 'další ordinaci' : `dalším ${done.length} ordinacím`}`,
    text: `Dobrý den,\n\njak jste si vybral(a), poslal jsem vaši poptávku také ${done.length === 1 ? 'této ordinaci' : 'těmto ordinacím'}:\n\n${list}\n\nOrdinace se vám ozve na telefon ${q.phone} nebo e-mail. O přijetí rozhoduje vždy ordinace.\n\nZa pár dní se vás jedním e-mailem zeptám, jestli se vám některá ozvala.\n\nMartin Mucha\nzubnikliniky.cz`,
  });
  if (adminEmail().length) await sendMail({
    to: adminEmail(), replyTo: q.email, subject: `[poptávka i dalším ordinacím] ${q.name} → ${done.length}× (původně ${orig.display_name})`,
    text: `Pacient poslal stejnou poptávku i dalším ordinacím (vybral sám na potvrzovací obrazovce).\n\nPůvodní ordinace: ${orig.display_name}\nOdesláno: ${done.map((d) => `${d.name}, ${d.city} (${d.km} km)`).join('; ')}`,
  });
  return json({ ok: true, sent: done.length, message: `Hotovo, poptávku jsem poslal také: ${done.map((d) => d.name).join(', ')}. Potvrzení najdete v e-mailu.` });
});
