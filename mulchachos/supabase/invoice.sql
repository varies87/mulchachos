-- An invoice page a customer opens from a text. The link is the key. Run after pay-text.sql.
create sequence if not exists public.crm_invoice_no start 1001;
alter table public.crm_jobs add column if not exists invoice_key text not null default substr(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 1, 24);
alter table public.crm_jobs add column if not exists invoice_no int not null default nextval('public.crm_invoice_no');
alter table public.crm_jobs add column if not exists invoice boolean;     -- null: automatic, on from $1,000
alter table public.crm_jobs add column if not exists invoice_line text;   -- what he typed for it
create unique index if not exists crm_jobs_invoice_key on public.crm_jobs(invoice_key);
revoke all on sequence public.crm_invoice_no from anon;
grant usage on sequence public.crm_invoice_no to authenticated;

-- Only finished, priced jobs. The job's own notes can hold private things, so they are never sent:
-- it is his typed line, or the quote the customer already has, or the material and the amount used.
create or replace function public.invoice_view(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'no', j.invoice_no, 'date', j.job_date, 'name', c.name, 'address', c.address, 'total', j.price, 'paid', j.paid,
    'line', nullif(trim(j.invoice_line), ''),
    'items', (select q.items from public.crm_quotes q where q.job_id = j.id and q.total = j.price and jsonb_array_length(q.items) > 0 order by q.created_at desc limit 1),
    'material', j.material,
    'amount', case when j.detail ~* '^\s*\d+(\.\d+)?\s*(bags?|yards?)\s*$' then trim(j.detail) end)
  from public.crm_jobs j join public.crm_customers c on c.id = j.customer_id
  where length(k) = 24 and j.invoice_key = k and j.status = 'Completed' and j.price > 0;
$$;
revoke all on function public.invoice_view(text) from public;
grant execute on function public.invoice_view(text) to anon, authenticated;
