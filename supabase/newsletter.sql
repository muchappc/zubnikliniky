-- Odběr měsíčního přehledu pro ordinace („Novinky pro ordinace“).
-- Jen se souhlasem: z formuláře na /pro-zubare/novinky s potvrzením odkazem v e-mailu,
-- nebo zaškrtnutím na stránce potvrzení stavu ordinace (odkaz přišel do schránky ordinace,
-- takže e-mail je ověřený a potvrzuje se rovnou).
-- Spustit jednou v Supabase → SQL Editor.

create table if not exists public.clinic_newsletter (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  clinic_id uuid references public.clinics(id) on delete set null,
  clinic_name text,
  okres text,
  kraj text,
  source text not null default 'web',      -- web, potvrzeni, poptavka, objednavka…
  token text not null unique,              -- pro potvrzení a odhlášení (nesmí se nikde zveřejnit)
  ip_hash text,
  created_at timestamptz not null default now(),
  confirm_sent_at timestamptz,
  confirmed_at timestamptz,                -- odebírá = confirmed_at je vyplněné a unsubscribed_at prázdné
  unsubscribed_at timestamptz
);
create index if not exists clinic_newsletter_okres_idx on public.clinic_newsletter (okres);

alter table public.clinic_newsletter enable row level security;
grant select, insert, update, delete on public.clinic_newsletter to anon, authenticated;
drop policy if exists clinic_newsletter_server_all on public.clinic_newsletter;
create policy clinic_newsletter_server_all on public.clinic_newsletter for all to anon using (public.is_server()) with check (public.is_server());
drop policy if exists clinic_newsletter_admin_all on public.clinic_newsletter;
create policy clinic_newsletter_admin_all on public.clinic_newsletter for all using (public.is_admin()) with check (public.is_admin());

-- Aktivní odběratelé pro rozesílku (Supabase → Table editor → export CSV).
create or replace view public.clinic_newsletter_active with (security_invoker = true) as
  select email, clinic_name, okres, kraj, source, confirmed_at, token
  from public.clinic_newsletter
  where confirmed_at is not null and unsubscribed_at is null;
