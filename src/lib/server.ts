// Pomocné funkce pro serverové API (běží na Vercelu jako serverless funkce).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const env = (k: string) => process.env[k] ?? (import.meta.env as any)[k] ?? '';

let _sb: SupabaseClient | null = null;
export function db() {
  if (!_sb) {
    // Web se k databázi hlásí veřejným klíčem + vlastním tajným „serverovým klíčem" v hlavičce
    // (viz supabase/server-key.sql). Alternativně lze použít service role klíč.
    const url = env('SUPABASE_URL') || env('PUBLIC_SUPABASE_URL');
    const service = env('SUPABASE_SERVICE_ROLE_KEY'), serverKey = env('SUPABASE_SERVER_KEY');
    const key = service || env('PUBLIC_SUPABASE_ANON_KEY');
    if (!url || !key || (!service && !serverKey)) throw new HttpError(503, 'Služba zatím není nastavená. Zkuste to prosím později.');
    _sb = createClient(url, key, {
      auth: { persistSession: false },
      global: service ? {} : { headers: { 'x-server-key': serverKey } },
    });
  }
  return _sb;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

// Obal pro POST handlery: parsování JSON, ochrana proti botům, jednotné chyby.
export function handler(fn: (body: any, ctx: { request: Request; ip: string }) => Promise<Response>) {
  return async ({ request, clientAddress }: { request: Request; clientAddress?: string }) => {
    try {
      let body: any = {};
      try { body = await request.json(); } catch { throw new HttpError(400, 'Neplatný požadavek.'); }
      if (body.website_url) return json({ ok: true, message: 'Odesláno.' }); // honeypot – tváříme se, že je vše OK
      if (typeof body._t === 'number' && body._t < 2500) throw new HttpError(400, 'Formulář byl odeslán příliš rychle. Zkuste to prosím znovu.');
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || clientAddress || '';
      return await fn(body, { request, ip });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Něco se pokazilo na mé straně. Zkuste to prosím za chvíli znovu.' }, 500);
    }
  };
}

export const hash = (s: string) => createHash('sha256').update(env('HASH_SALT') + '|' + s.trim().toLowerCase()).digest('hex');
export const token = () => randomBytes(24).toString('base64url');

// Podpis pro rozeslání stejné poptávky dalším ordinacím (pacient vybere na potvrzovací obrazovce).
const signCopy = (inquiryId: string) =>
  createHmac('sha256', env('HASH_SALT') + '|inquiry-copy').update(inquiryId).digest('base64url').slice(0, 32);
export const inquiryCopyToken = (inquiryId: string) => signCopy(inquiryId);
export function verifyInquiryCopy(inquiryId: unknown, t: unknown): boolean {
  if (!isUuid(inquiryId) || typeof t !== 'string') return false;
  const a = Buffer.from(signCopy(inquiryId as string)), b = Buffer.from(t);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Podepsané odkazy pro ordinace (potvrzení stavu, odhlášení) – bez přihlašování, platné jen pro danou ordinaci a akci.
export const CLINIC_ACTIONS = ['ano', 'omezene', 'ne', 'odhlasit', 'stop'] as const;
export type ClinicAction = typeof CLINIC_ACTIONS[number];
const sign = (clinicId: string, action: string) =>
  createHmac('sha256', env('HASH_SALT') + '|clinic-link').update(`${clinicId}|${action}`).digest('base64url').slice(0, 32);
export const clinicLink = (clinicId: string, action: ClinicAction) =>
  `${siteUrl()}/ordinace/potvrzeni?c=${clinicId}&a=${action}&t=${sign(clinicId, action)}`;
export function verifyClinicLink(clinicId: unknown, action: unknown, t: unknown): ClinicAction | null {
  if (!isUuid(clinicId) || !CLINIC_ACTIONS.includes(action as ClinicAction) || typeof t !== 'string') return null;
  const a = Buffer.from(sign(clinicId as string, action as string)), b = Buffer.from(t);
  return a.length === b.length && timingSafeEqual(a, b) ? (action as ClinicAction) : null;
}

// Podepsané odkazy pro pacienty – zpětná vazba „ozvala se vám ordinace?“ k jedné poptávce.
export const INQUIRY_FEEDBACK = ['ano', 'ne'] as const;
export type InquiryFeedback = typeof INQUIRY_FEEDBACK[number];
const signInquiry = (inquiryId: string, answer: string) =>
  createHmac('sha256', env('HASH_SALT') + '|inquiry-feedback').update(`${inquiryId}|${answer}`).digest('base64url').slice(0, 32);
export const inquiryFeedbackLink = (inquiryId: string, answer: InquiryFeedback) =>
  `${siteUrl()}/poptavka/ozvali-se?p=${inquiryId}&a=${answer}&t=${signInquiry(inquiryId, answer)}`;
export function verifyInquiryFeedback(inquiryId: unknown, answer: unknown, t: unknown): InquiryFeedback | null {
  if (!isUuid(inquiryId) || !INQUIRY_FEEDBACK.includes(answer as InquiryFeedback) || typeof t !== 'string') return null;
  const a = Buffer.from(signInquiry(inquiryId as string, answer as string)), b = Buffer.from(t);
  return a.length === b.length && timingSafeEqual(a, b) ? (answer as InquiryFeedback) : null;
}

// Podepsaný odkaz pro ordinaci – odpověď na jednu konkrétní recenzi (bez přihlašování, lze použít opakovaně k úpravě).
const signReview = (reviewId: string) =>
  createHmac('sha256', env('HASH_SALT') + '|review-reply').update(reviewId).digest('base64url').slice(0, 32);
export const reviewReplyLink = (reviewId: string) => `${siteUrl()}/ordinace/odpoved-na-recenzi?r=${reviewId}&t=${signReview(reviewId)}`;
export function verifyReviewReply(reviewId: unknown, t: unknown): boolean {
  if (!isUuid(reviewId) || typeof t !== 'string') return false;
  const a = Buffer.from(signReview(reviewId as string)), b = Buffer.from(t);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function str(v: unknown,{ min = 0, max = 2000, name = 'Pole' } = {}) {
  const s = String(v ?? '').trim();
  if (s.length < min) throw new HttpError(400, min <= 1 ? `${name} je povinné.` : `${name} je příliš krátké (alespoň ${min} znaků).`);
  if (s.length > max) throw new HttpError(400, `${name} je příliš dlouhé (nejvýše ${max} znaků).`);
  return s;
}
export function email(v: unknown, required = true) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s && !required) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) || s.length > 200) throw new HttpError(400, 'Zkontrolujte prosím e-mailovou adresu.');
  return s;
}
export const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

export async function getClinic(id: unknown) {
  if (!isUuid(id)) throw new HttpError(400, 'Neznámá ordinace.');
  const { data } = await db().from('clinics').select('id, slug, display_name, email, premium, city, inquiry_optout, accepts_new, lat, lng, categories').eq('id', id).maybeSingle();
  if (!data) throw new HttpError(404, 'Ordinaci jsem nenašel.');
  return data;
}

export const siteUrl = () => env('PUBLIC_SITE_URL') || 'https://www.zubnikliniky.cz';
// ADMIN_EMAIL může obsahovat víc adres oddělených čárkou (např. leady@ a soukromý Gmail).
export const adminEmail = () => (env('ADMIN_EMAIL') || '').split(',').map((s) => s.trim()).filter(Boolean);

export const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Odeslání e-mailu přes Resend (https://resend.com). Bez klíče jen zaloguje.
export async function sendMail(opts: { to: string | string[]; subject: string; text: string; replyTo?: string; html?: string; headers?: Record<string, string>; from?: string }) {
  const key = env('RESEND_API_KEY');
  const from = opts.from || env('MAIL_FROM') || 'zubnikliniky.cz <leady@zubnikliniky.cz>';
  if (!key) { console.warn('[mail] RESEND_API_KEY chybí, e-mail neodeslán:', opts.subject, opts.to); return false; }
  const html = opts.html ?? `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.55;color:#06303b;max-width:560px">${escapeHtml(opts.text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#034758">$1</a>')
    .replace(/\n/g, '<br>')}</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: opts.to, subject: opts.subject, text: opts.text, html, reply_to: opts.replyTo, headers: opts.headers }),
  });
  if (!res.ok) { console.error('[mail] Resend chyba', res.status, await res.text()); return false; }
  return true;
}

// Spustí nový build webu (aby se zveřejnily recenze a změny z administrace).
// Přestavba webu. Okamžitě jen na výslovný pokyn (admin, platba); jinak se jen poznamená
// a web se přestaví nejvýš jednou za hodinu (/api/cron/rebuild, spouští pg_cron v Supabase).
// Šetří to Deployment Storage na Vercelu.
export async function triggerRebuild(opts: { now?: boolean } = {}) {
  if (!opts.now) {
    const { error } = await db().from('site_state').update({ rebuild_pending: true }).eq('id', 1);
    return !error;
  }
  const hook = env('VERCEL_DEPLOY_HOOK_URL');
  if (!hook) return false;
  const r = await fetch(hook, { method: 'POST' }).catch(() => null);
  if (r?.ok) await db().from('site_state').update({ rebuild_pending: false, last_rebuild_at: new Date().toISOString() }).eq('id', 1);
  return !!r?.ok;
}

export async function requireAdmin(request: Request) {
  const jwt = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!jwt) throw new HttpError(401, 'Nepřihlášen.');
  const { data } = await db().auth.getUser(jwt);
  if (!data.user) throw new HttpError(401, 'Nepřihlášen.');
  const { data: adm } = await db().from('admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
  if (!adm) throw new HttpError(403, 'Nemáte oprávnění správce.');
  return data.user;
}
