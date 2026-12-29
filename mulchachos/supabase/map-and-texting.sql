-- Already applied. Pins for the customer map, and what the texting rule needs.
alter table public.crm_customers add column if not exists lat double precision, add column if not exists lng double precision, add column if not exists geo_address text, add column if not exists text_ok_at timestamptz, add column if not exists no_texts boolean not null default false;
alter table public.estimate_requests add column if not exists text_ok boolean not null default false;
create table if not exists public.crm_touches (id bigint generated always as identity primary key, customer_id uuid not null references public.crm_customers(id) on delete cascade, kind text not null, sent_on date not null, created_at timestamptz not null default now());
create index if not exists crm_touches_customer on public.crm_touches(customer_id, sent_on);
alter table public.crm_touches enable row level security;
create policy crm_touches_admin on public.crm_touches for all to authenticated using (public.is_admin()) with check (public.is_admin());
