-- Quotes open as a web page from a private link, instead of a PDF. Run after invoice.sql.
alter table public.crm_quotes add column if not exists key text not null default substr(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 1, 24);
alter table public.crm_quotes add column if not exists title text;
create unique index if not exists crm_quotes_key on public.crm_quotes(key);

create or replace function public.quote_view(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'date', (q.created_at at time zone 'America/Chicago')::date, 'name', c.name, 'address', c.address,
    'title', q.title, 'intro', q.intro, 'notes', q.notes, 'items', q.items, 'total', q.total)
  from public.crm_quotes q join public.crm_customers c on c.id = q.customer_id
  where length(k) = 24 and q.key = k and jsonb_array_length(q.items) > 0;
$$;
revoke all on function public.quote_view(text) from public;
grant execute on function public.quote_view(text) to anon, authenticated;
