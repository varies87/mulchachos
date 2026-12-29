-- Already applied. Limits for the send-admin-code edge function: one code a
-- minute, 20 a day. Only the service role can call it.
create table if not exists public.admin_code_sends (id bigint generated always as identity primary key, sent_at timestamptz not null default now());
alter table public.admin_code_sends enable row level security;
revoke all on public.admin_code_sends from anon, authenticated;

create or replace function public.claim_admin_code_send() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(724119);
  if exists (select 1 from public.admin_code_sends where sent_at > now() - interval '60 seconds')
     or (select count(*) from public.admin_code_sends where sent_at > now() - interval '1 day') >= 20 then
    return false;
  end if;
  insert into public.admin_code_sends default values;
  return true;
end $$;
revoke all on function public.claim_admin_code_send() from public, anon, authenticated;
grant execute on function public.claim_admin_code_send() to service_role;
