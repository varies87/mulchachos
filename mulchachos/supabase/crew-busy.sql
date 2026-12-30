-- Days and times a crew member can't work. He adds and removes them through his own link.
create table if not exists public.crm_crew_busy (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crm_crew(id) on delete cascade,
  start_on date not null,
  end_on date,           -- last day, for a one-time block
  weekdays smallint[],   -- 0 is Sunday. Set for a block that repeats every week
  start_time time,       -- both empty means all day
  end_time time,
  note text check (length(note) <= 80),
  created_at timestamptz not null default now(),
  check ((weekdays is null and end_on is not null and end_on >= start_on and end_on <= start_on + 120)
      or (weekdays is not null and end_on is null and cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])),
  check ((start_time is null and end_time is null) or end_time > start_time)
);
create index if not exists crm_crew_busy_crew on public.crm_crew_busy(crew_id);
alter table public.crm_crew_busy enable row level security;
create policy crm_crew_busy_admin on public.crm_crew_busy for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.crew_busy(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'start_on', b.start_on, 'end_on', b.end_on, 'weekdays', b.weekdays,
    'start_time', to_char(b.start_time, 'HH24:MI'), 'end_time', to_char(b.end_time, 'HH24:MI'), 'note', b.note) order by b.start_on, b.start_time nulls first), '[]'::jsonb)
  from public.crm_crew_busy b join public.crm_crew w on w.id = b.crew_id
  where w.key = k and w.active and length(k) = 32
    and (b.end_on is null or b.end_on >= (now() at time zone 'America/Chicago')::date - 7);
$$;

create or replace function public.crew_busy_add(k text, p_start date, p_end date, p_days smallint[], p_from time, p_to time, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  select id into who from public.crm_crew where key = k and active and length(k) = 32;
  if who is null or p_start < (now() at time zone 'America/Chicago')::date - 1 or p_start > (now() at time zone 'America/Chicago')::date + 400 then return false; end if;
  perform pg_advisory_xact_lock(hashtext(who::text));
  if (select count(*) from public.crm_crew_busy where crew_id = who and (end_on is null or end_on >= (now() at time zone 'America/Chicago')::date)) >= 60 then return false; end if;
  insert into public.crm_crew_busy (crew_id, start_on, end_on, weekdays, start_time, end_time, note)
  values (who, p_start, case when p_days is null then coalesce(p_end, p_start) end, p_days, p_from, p_to, nullif(left(trim(p_note), 80), ''));
  return true;
end $$;

create or replace function public.crew_busy_remove(k text, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.crm_crew_busy b using public.crm_crew w where w.id = b.crew_id and w.key = k and w.active and length(k) = 32 and b.id = p_id;
  return found;
end $$;
revoke all on function public.crew_busy(text), public.crew_busy_add(text, date, date, smallint[], time, time, text), public.crew_busy_remove(text, uuid) from public;
grant execute on function public.crew_busy(text), public.crew_busy_add(text, date, date, smallint[], time, time, text), public.crew_busy_remove(text, uuid) to anon, authenticated;
