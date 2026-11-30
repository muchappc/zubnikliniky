import { handler, json, str, email, siteUrl, HttpError } from '../../../lib/server';
import { stripe } from '../../../lib/stripe';
import { znpInsurer, ZNP_PATH, ZNP_PRICE_CZK } from '../../../lib/znp';
export const prerender = false;

const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';

export const POST = handler(async (b) => {
  const first_name = str(b.first_name, { min: 2, max: 60, name: 'Jméno' });
  const last_name = str(b.last_name, { min: 2, max: 60, name: 'Příjmení' });
  const mail = email(b.email);
  const phone = str(b.phone, { min: 9, max: 25, name: 'Telefon' });
  const city = str(b.city, { max: 80, name: 'Obec' });
  const ins = znpInsurer(b.insurer);
  if (!ins) throw new HttpError(400, 'Vyberte prosím svou zdravotní pojišťovnu.');
  const bd = String(b.birth_date ?? '');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bd);
  const birth = m ? new Date(`${bd}T12:00:00Z`) : null;
  if (!birth || isNaN(+birth) || birth > new Date() || +m![1] < 1900) throw new HttpError(400, 'Zadejte prosím platné datum narození.');
  if (!b.terms) throw new HttpError(400, 'Pro pokračování potřebuji souhlas s podmínkami služby.');

  const priceId = env('ZNP_PRICE_ID') || 'price_1UazQ3CmlZ8HHkwLjQAWo2oE';
  const metadata = { service: 'znp', first_name, last_name, birth_date: bd, email: mail, phone, insurer: ins.value, city };
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    locale: 'cs',
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: mail,
    customer_creation: 'if_required',
    metadata,
    payment_intent_data: { description: `Žádost o zubaře – ${first_name} ${last_name} (${ins.value})`, metadata },
    success_url: `${siteUrl()}${ZNP_PATH}/odeslano?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl()}${ZNP_PATH}?zruseno=1#objednat`,
  });
  return json({ ok: true, url: session.url, value: ZNP_PRICE_CZK });
});
