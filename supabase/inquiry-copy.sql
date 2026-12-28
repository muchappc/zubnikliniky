-- Poptávka i dalším ordinacím v okolí: kopie poptávky, kterou pacient sám poslal dalším ordinacím
-- z potvrzovací obrazovky (/api/inquiry-copy). Odkazuje na původní poptávku.
alter table public.inquiries add column if not exists copy_of uuid references public.inquiries(id) on delete set null;
create index if not exists inquiries_copy_of_idx on public.inquiries (copy_of) where copy_of is not null;
