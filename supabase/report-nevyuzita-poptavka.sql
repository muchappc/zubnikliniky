-- Přehled „nevyužitá poptávka v okolí“ (jen čtení).
-- Pro každou ordinaci, která potvrdila „bere“ / „omezeně“: kolik poptávek za posledních 30 dní šlo
-- v jejím okrese ordinacím, které nové pacienty neberou nebo to nepotvrdily.
-- Registrace se počítají jen zubařům, hygiena jen ordinacím s dentální hygienou.
with acc as (
  select id, display_name, city, okres, accepts_new, premium, categories, offer_consent_at is not null as chce_nabidku
  from public.clinics
  where accepts_new in ('ano', 'omezene') and not coalesce(hidden, false)
),
lost as (
  select i.id, i.patient_type, c.okres
  from public.inquiries i
  join public.clinics c on c.id = i.clinic_id
  where i.created_at > now() - interval '30 days'
    and coalesce(c.accepts_new, '') not in ('ano', 'omezene')
)
select acc.display_name as ordinace, acc.city as mesto, acc.okres, acc.accepts_new as stav,
       acc.premium, acc.chce_nabidku,
       count(lost.id) as poptavek_v_okresu,
       count(lost.id) filter (where lost.patient_type in ('novy-dospely', 'novy-dite')) as registraci,
       count(lost.id) filter (where lost.patient_type = 'hygiena') as hygien
from acc
left join lost on lost.okres = acc.okres
  and case when lost.patient_type = 'hygiena' then 'dentalni-hygiena' = any(acc.categories) else 'zubar' = any(acc.categories) end
group by 1, 2, 3, 4, 5, 6
order by poptavek_v_okresu desc, ordinace;
