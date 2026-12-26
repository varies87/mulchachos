-- Customer tracker for the admin panel. Additive: new tables only.
-- Everything is admin-only through is_admin(); nothing here is public.

create table if not exists crm_customers (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  phone              text,
  email              text,
  address            text,
  zip                text,
  lead_source        text,
  notes              text,
  preferences        text,
  future_projects    text,
  left_review        boolean not null default false,
  last_annual_checkin date,
  created_at         timestamptz not null default now()
);

create table if not exists crm_jobs (
  id               uuid primary key default gen_random_uuid(),
  customer_id      uuid not null references crm_customers(id) on delete cascade,
  job_date         date,
  material         text,
  detail           text,
  qty              numeric(10,2),
  price            numeric(10,2),
  status           text not null default 'Quoted'
                     check (status in ('Quoted','Scheduled','Completed','Cancelled')),
  paid             boolean not null default false,
  payment_method   text,
  notes            text,
  checkin_48h      text check (checkin_48h in ('done','skip')),
  checkin_6mo      text check (checkin_6mo in ('done','skip')),
  created_at       timestamptz not null default now()
);

create index if not exists crm_jobs_customer on crm_jobs (customer_id);
create index if not exists crm_jobs_status_date on crm_jobs (status, job_date);

alter table crm_customers enable row level security;
alter table crm_jobs enable row level security;

drop policy if exists crm_customers_admin on crm_customers;
create policy crm_customers_admin on crm_customers
  for all using (is_admin()) with check (is_admin());

drop policy if exists crm_jobs_admin on crm_jobs;
create policy crm_jobs_admin on crm_jobs
  for all using (is_admin()) with check (is_admin());

-- Schedule: jobs and estimates get a Dallas wall-clock time (no time zone).
alter table crm_jobs
  add column if not exists scheduled_at timestamp,
  add column if not exists appointment_type text check (appointment_type in ('estimate','job')),
  add column if not exists request_id uuid unique;
create index if not exists crm_jobs_scheduled on crm_jobs (scheduled_at) where scheduled_at is not null;

-- Job costs, for profit per job. Labor is costed at $20/hour in the app.
alter table crm_jobs
  add column if not exists material_cost numeric(10,2),
  add column if not exists labor_hours numeric(6,2),
  add column if not exists other_cost numeric(10,2);

-- Allow the statuses the admin Requests page offers (quoted, closed) alongside the originals.
alter table estimate_requests drop constraint if exists estimate_requests_status_check;
alter table estimate_requests add constraint estimate_requests_status_check
  check (status = any (array['new','contacted','scheduled','quoted','closed','done','lost']));

-- Notes Harrison writes for Claude when drafting a quote for a job.
alter table crm_jobs add column if not exists quote_notes text;

-- Log of every quote PDF made (saved to share, or emailed), with the PDF kept in storage.
create table if not exists crm_quotes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references crm_customers(id) on delete cascade,
  job_id uuid references crm_jobs(id) on delete set null,
  total numeric not null,
  items jsonb not null default '[]',
  intro text,
  notes text,
  via text not null default 'saved' check (via in ('email','saved','text')),
  sent_to text,
  pdf_path text,
  created_at timestamptz not null default now()
);
create index if not exists crm_quotes_customer on crm_quotes(customer_id, created_at desc);
create index if not exists crm_quotes_created on crm_quotes(created_at desc);
alter table crm_quotes enable row level security;
create policy crm_quotes_admin on crm_quotes for all using (is_admin()) with check (is_admin());
insert into storage.buckets (id, name, public) values ('quotes', 'quotes', false) on conflict do nothing;
create policy quotes_admin_read on storage.objects for select using (bucket_id = 'quotes' and is_admin());
create policy quotes_admin_write on storage.objects for insert with check (bucket_id = 'quotes' and is_admin());
create policy quotes_admin_delete on storage.objects for delete using (bucket_id = 'quotes' and is_admin());

-- The quote Harrison is working on for a job, saved as he types so nothing is lost.
alter table crm_jobs add column if not exists quote_draft jsonb;
