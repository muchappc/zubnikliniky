-- Ordinace potvrdí ve formuláři /ordinace/potvrzeni, že ošetřuje i děti (NRPZS dětskou stomatologii jako obor nevede).
alter table clinics add column if not exists treats_kids boolean;
comment on column clinics.treats_kids is 'Potvrdila ordinace: ošetřuje i děti (null = neodpověděla).';

-- Přehled
-- select count(*) filter (where treats_kids) ano, count(*) filter (where treats_kids = false) ne from clinics;
