-- Samostatné dentální hygienistky (bez zubaře), kterým ještě nešel ověřovací e-mail.
-- Pořadí stejné jako v rozesílce: nejdřív s poptávkou, pak podle zobrazení za 14 dní. Jen čtení.
with h as (
  select c.id, c.display_name, c.city, c.okres, c.kraj, c.email
  from clinics c
  where 'dentalni-hygiena' = any(c.categories) and not 'zubar' = any(c.categories)
    and not c.hidden and not c.premium and not c.inquiry_optout and c.email <> ''
    and c.verify_sent_at is null and c.mail_optout_at is null and c.accepts_new_by_clinic is not true
)
select h.display_name, h.city, h.okres, h.kraj, h.email,
  (select count(*) from inquiries i where i.clinic_id = h.id) as poptavky,
  coalesce((select sum(s.count) from clinic_stats s where s.clinic_id = h.id and s.kind = 'view' and s.day > current_date - 14), 0) as zobrazeni_14d
from h
order by (select count(*) from inquiries i where i.clinic_id = h.id) > 0 desc, zobrazeni_14d desc, h.kraj;
