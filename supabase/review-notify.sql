-- Upozornění ordinací na nové recenze (větev recenze-upozorneni).
-- Spustit v Supabase SQL editoru PŘED nasazením.
alter table public.reviews add column if not exists clinic_notified_at timestamptz;

-- Ordinace, kterým upozornění na recenze neposílám (rozhodnutí správce).
alter table public.clinics add column if not exists review_notify_off boolean not null default false;
update public.clinics set review_notify_off = true where id = 'b5cab8cd-5e20-4ab4-b586-e5b06882a7a6'; -- DENTICS DR. BARAN, Ostrava

-- Přehled: recenze, upozornění a odpovědi ordinací
-- select r.created_at::date, r.rating, c.display_name, c.review_notify_off, r.clinic_notified_at, r.clinic_reply_at
-- from public.reviews r join public.clinics c on c.id = r.clinic_id where r.status = 'published' order by r.created_at desc;
