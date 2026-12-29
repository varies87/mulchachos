-- Applied 2026-12-29. A text written for one person, used once in place of the standard follow-up.
alter table public.crm_jobs add column if not exists text_draft text;
