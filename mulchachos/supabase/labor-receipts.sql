-- Crew pay lines per job, and expenses logged from receipts.
create table if not exists crm_labor (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references crm_jobs(id) on delete cascade,
  worker text not null default '',
  hours numeric(6,2) not null default 0,
  rate numeric(6,2) not null default 20,
  created_at timestamptz not null default now()
);
create index if not exists crm_labor_job on crm_labor(job_id);

create table if not exists crm_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date,
  vendor text,
  amount numeric(10,2) not null default 0,
  category text,
  job_id uuid references crm_jobs(id) on delete set null,
  notes text,
  receipt_path text,
  created_at timestamptz not null default now()
);
create index if not exists crm_expenses_date on crm_expenses(expense_date);

alter table crm_labor enable row level security;
alter table crm_expenses enable row level security;
create policy crm_labor_admin on crm_labor for all using (is_admin()) with check (is_admin());
create policy crm_expenses_admin on crm_expenses for all using (is_admin()) with check (is_admin());

insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict do nothing;
create policy receipts_admin_read on storage.objects for select using (bucket_id = 'receipts' and is_admin());
create policy receipts_admin_write on storage.objects for insert with check (bucket_id = 'receipts' and is_admin());
create policy receipts_admin_delete on storage.objects for delete using (bucket_id = 'receipts' and is_admin());

-- Quote nudges and job photos.
alter table crm_jobs add column if not exists quote_followup_at date;
create table if not exists crm_job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references crm_jobs(id) on delete cascade,
  path text not null,
  kind text not null default 'after' check (kind in ('before','after')),
  created_at timestamptz not null default now()
);
create index if not exists crm_job_photos_job on crm_job_photos(job_id);
alter table crm_job_photos enable row level security;
create policy crm_job_photos_admin on crm_job_photos for all using (is_admin()) with check (is_admin());
insert into storage.buckets (id, name, public) values ('job-photos', 'job-photos', false) on conflict do nothing;
create policy job_photos_admin_read on storage.objects for select using (bucket_id = 'job-photos' and is_admin());
create policy job_photos_admin_write on storage.objects for insert with check (bucket_id = 'job-photos' and is_admin());
create policy job_photos_admin_delete on storage.objects for delete using (bucket_id = 'job-photos' and is_admin());

-- Quotes that people want later (for example, spring mulch).
alter table crm_jobs add column if not exists remind_on date, add column if not exists quote_anchor date;

-- Log of quick updates applied by voice or text.
create table if not exists crm_update_log (
  id uuid primary key default gen_random_uuid(),
  input text not null,
  actions jsonb,
  results jsonb,
  created_at timestamptz not null default now()
);
alter table crm_update_log enable row level security;
create policy crm_update_log_admin on crm_update_log for all using (is_admin()) with check (is_admin());
