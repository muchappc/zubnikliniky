-- Větev profil-bez-kontaktu: spustit PŘED merge.
-- Povolí nový druh události 'alt' = proklik z profilu ordinace bez kontaktu na ověřenou ordinaci v okolí.
alter table public.clinic_stats drop constraint if exists clinic_stats_kind_check;
alter table public.clinic_stats add constraint clinic_stats_kind_check
  check (kind = any (array['view', 'web', 'phone', 'email', 'map', 'inquiry', 'alt']));

-- Vyhodnocení po nasazení (např. po 14 dnech):
-- select
--   (select coalesce(sum(count),0) from clinic_stats where kind = 'alt' and day >= current_date - 14) as prokliky_na_overene,
--   (select count(*) from inquiries i join clinics c on c.id = i.clinic_id
--     where i.created_at >= now() - interval '14 days' and coalesce(c.email,'') = '' and coalesce(c.phone,'') = '') as poptavky_do_slepe_ulicky;
