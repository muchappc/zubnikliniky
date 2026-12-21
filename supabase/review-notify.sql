-- Upozornění ordinací na nové recenze (větev recenze-upozorneni).
-- Spustit v Supabase SQL editoru PŘED nasazením.
alter table public.reviews add column if not exists clinic_notified_at timestamptz;

-- Přehled: recenze, upozornění a odpovědi ordinací
-- select r.created_at::date, r.rating, c.display_name, r.clinic_notified_at, r.clinic_reply_at
-- from public.reviews r join public.clinics c on c.id = r.clinic_id where r.status = 'published' order by r.created_at desc;
