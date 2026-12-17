-- Zpětná vazba od pacienta k poptávce („Ozvala se vám ordinace?“).
-- Spustit v Supabase SQL editoru PŘED nasazením kódu (cron /api/cron/inquiries s těmito sloupci počítá).
alter table public.inquiries
  add column if not exists feedback_asked_at timestamptz,   -- kdy odešel pacientovi dotaz
  add column if not exists patient_feedback text check (patient_feedback in ('ano','ne')),
  add column if not exists patient_feedback_at timestamptz;

create index if not exists inquiries_feedback_idx on public.inquiries (status, created_at) where handled_at is null and feedback_asked_at is null;
