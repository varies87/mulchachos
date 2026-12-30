-- Notifications for the crew links. A phone signs up through its own link.
-- Only an admin can read the sign-ups or the sending key.
create table if not exists public.crm_push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);
create table if not exists public.crm_crew_push (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crm_crew(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists crm_crew_push_crew on public.crm_crew_push(crew_id);
alter table public.crm_push_keys enable row level security;
alter table public.crm_crew_push enable row level security;
create policy crm_push_keys_admin on public.crm_push_keys for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crm_crew_push_admin on public.crm_crew_push for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- The public half of the key, which a phone needs to sign up.
create or replace function public.crew_push_key(k text) returns text
language sql stable security definer set search_path = '' as $$
  select p.public_key from public.crm_push_keys p where exists (select 1 from public.crm_crew where key = k and active and length(k) = 32);
$$;

-- Save this phone. Only the real notification services are accepted, and five phones each.
create or replace function public.crew_push_save(k text, p_endpoint text, p_p256dh text, p_auth text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  select id into who from public.crm_crew where key = k and active and length(k) = 32;
  if who is null or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100
     or p_endpoint !~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/' then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext(who::text));
  insert into public.crm_crew_push (crew_id, endpoint, p256dh, auth) values (who, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set crew_id = excluded.crew_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.crm_crew_push where crew_id = who and id not in
    (select id from public.crm_crew_push where crew_id = who order by created_at desc, id limit 5);
  return true;
end $$;
revoke all on function public.crew_push_key(text), public.crew_push_save(text, text, text, text) from public;
grant execute on function public.crew_push_key(text), public.crew_push_save(text, text, text, text) to anon, authenticated;
