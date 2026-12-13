-- Předávání poptávek z okolí (pilot zdarma, později součást prémiového profilu).
-- Spustit jednou v Supabase SQL editoru PŘED nasazením větve poptavky-do-okoli.

-- Ordinace souhlasí, že jí smím posílat poptávky pacientů z okolí, kteří jinde nesehnali místo.
alter table public.clinics add column if not exists referral_consent_at timestamptz;

-- Pacient souhlasí, že jeho poptávku smím předat ověřené ordinaci v okolí, pokud vybraná nebere.
alter table public.inquiries add column if not exists referral_ok boolean not null default false;

-- Evidence předaných poptávek – podklad pro měsíční přehled „předal jsem vám X poptávek“.
create table if not exists public.inquiry_referrals (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  reason text not null check (reason in ('neprijima', 'bez-kontaktu', 'ordinace-odmitla')),
  km int,
  sent_at timestamptz not null default now(),
  unique (inquiry_id, clinic_id)
);
create index if not exists inquiry_referrals_clinic_idx on public.inquiry_referrals (clinic_id, sent_at desc);

alter table public.inquiry_referrals enable row level security;
grant select, insert, update, delete on public.inquiry_referrals to anon, authenticated;
drop policy if exists inquiry_referrals_server_all on public.inquiry_referrals;
create policy inquiry_referrals_server_all on public.inquiry_referrals for all to anon using (public.is_server()) with check (public.is_server());
drop policy if exists inquiry_referrals_admin_all on public.inquiry_referrals;
create policy inquiry_referrals_admin_all on public.inquiry_referrals for all using (public.is_admin()) with check (public.is_admin());
