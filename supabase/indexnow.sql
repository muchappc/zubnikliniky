-- IndexNow + Seznam: podklady pro /api/cron/indexnow. Spustit jednou v Supabase SQL Editoru PŘED merge větve seznam-indexnow.

-- 1) Kdy se naposledy změnily VEŘEJNÉ údaje ordinace (to, co je vidět na profilu).
--    updated_at nestačí – mění se i při rozesílkách (verify_sent_at, offer_sent_at…), které stránku nemění.
alter table public.clinics add column if not exists public_changed_at timestamptz;

create or replace function public.clinics_public_changed() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or (
    old.slug, old.display_name, old.legal_name, old.categories, old.street, old.zip, old.city, old.city_part, old.okres, old.kraj,
    old.lat, old.lng, old.phone, old.email, old.web, old.description, old.photos, old.insurers,
    old.accepts_new, old.accepts_new_checked_at, old.accepts_new_note, old.opening_hours, old.premium, old.hidden, old.merged_into
  ) is distinct from (
    new.slug, new.display_name, new.legal_name, new.categories, new.street, new.zip, new.city, new.city_part, new.okres, new.kraj,
    new.lat, new.lng, new.phone, new.email, new.web, new.description, new.photos, new.insurers,
    new.accepts_new, new.accepts_new_checked_at, new.accepts_new_note, new.opening_hours, new.premium, new.hidden, new.merged_into
  ) then
    new.public_changed_at = now();
  end if;
  return new;
end $$;

drop trigger if exists clinics_public_changed on public.clinics;
create trigger clinics_public_changed before insert or update on public.clinics
  for each row execute function public.clinics_public_changed();

-- Zveřejněná recenze nebo odpověď ordinace mění profil ordinace.
create or replace function public.reviews_public_changed() returns trigger language plpgsql as $$
begin
  if (new.status = 'published' or (tg_op = 'UPDATE' and old.status = 'published'))
     and (tg_op = 'INSERT' or (old.status, old.text, old.rating, old.author_name, old.clinic_reply)
          is distinct from (new.status, new.text, new.rating, new.author_name, new.clinic_reply)) then
    update public.clinics set public_changed_at = now() where id = new.clinic_id;
  end if;
  return new;
end $$;

drop trigger if exists reviews_public_changed on public.reviews;
create trigger reviews_public_changed after insert or update on public.reviews
  for each row execute function public.reviews_public_changed();

-- 2) Do kdy už bylo oznámeno.
alter table public.site_state add column if not exists indexnow_at timestamptz;

-- 3) Hodinové spuštění (40 minut po kontrole přestavby v :07, ať je build hotový). Stejný klíč jako ostatní úlohy.
select cron.schedule('zubnikliniky-indexnow', '47 * * * *', $$
  select net.http_get(
    url := 'https://www.zubnikliniky.cz/api/cron/indexnow',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'rebuild_key')),
    timeout_milliseconds := 60000
  );
$$);
