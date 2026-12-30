-- "I'm in" / "Can't make it", clocking in and out, notifications for Harrison,
-- and a reminder to clock in when a job starts.
alter table public.crm_job_crew
  add column if not exists answer text check (answer in ('in', 'out')),
  add column if not exists answered_at timestamptz,
  add column if not exists reminded_at timestamptz;
alter table public.crm_crew_reports add column if not exists clock_hours numeric(5,2);
alter table public.crm_push_keys add column if not exists send_hash text; -- lets our own server, and nothing else, send

create table if not exists public.crm_crew_clock (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.crm_jobs(id) on delete cascade,
  crew_id uuid not null references public.crm_crew(id) on delete cascade,
  in_at timestamptz not null default now(),
  out_at timestamptz check (out_at >= in_at),
  nudged_at timestamptz
);
create index if not exists crm_crew_clock_job on public.crm_crew_clock(job_id, crew_id);
create unique index if not exists crm_crew_clock_open on public.crm_crew_clock(crew_id) where out_at is null; -- one job at a time

create table if not exists public.crm_admin_push (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique, p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
-- Notifications waiting to go out. No crew_id means it is for Harrison.
create table if not exists public.crm_notices (
  id bigint generated always as identity primary key,
  crew_id uuid references public.crm_crew(id) on delete cascade,
  title text not null, body text not null default '', tag text, path text,
  created_at timestamptz not null default now(), claimed_at timestamptz
);
create index if not exists crm_notices_waiting on public.crm_notices(created_at) where claimed_at is null;

alter table public.crm_crew_clock enable row level security;
alter table public.crm_admin_push enable row level security;
alter table public.crm_notices enable row level security;
create policy crm_crew_clock_admin on public.crm_crew_clock for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crm_admin_push_admin on public.crm_admin_push for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crm_notices_admin on public.crm_notices for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- A new time needs a new answer and a new reminder.
create or replace function public.crew_time_moved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.crm_job_crew set answer = null, answered_at = null, reminded_at = null where job_id = new.id;
  return new;
end $$;
drop trigger if exists crm_jobs_time_moved on public.crm_jobs;
create trigger crm_jobs_time_moved after update of scheduled_at on public.crm_jobs
  for each row when (old.scheduled_at is distinct from new.scheduled_at) execute function public.crew_time_moved();
revoke all on function public.crew_time_moved() from public, anon, authenticated;

-- "Wed, Dec 30 at 8 AM"
create or replace function public.crew_when(t timestamp) returns text language sql immutable set search_path = '' as $$
  select to_char(t, 'FMDy, FMMon FMDD') || ' at ' || replace(to_char(t, 'FMHH12:MI AM'), ':00', '');
$$;
create or replace function public.crew_first(n text) returns text language sql immutable set search_path = '' as $$ select split_part(trim(n), ' ', 1) $$;
revoke all on function public.crew_when(timestamp), public.crew_first(text) from public, anon, authenticated;

create or replace function public.crew_home(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', w.name,
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id,
        'at', to_char(j.scheduled_at, 'YYYY-MM-DD"T"HH24:MI:SS'),
        'customer', c.name,
        'phone', c.phone,
        'address', c.address,
        'material', case when j.material like '%$%' then null else j.material end,
        'detail', case when j.detail like '%$%' then null else j.detail end,
        'note', j.crew_note,
        'answer', a.answer,
        'clock_in', (select k1.in_at from public.crm_crew_clock k1 where k1.job_id = j.id and k1.crew_id = w.id and k1.out_at is null),
        'clock_seconds', (select coalesce(sum(extract(epoch from k2.out_at - k2.in_at)), 0)::int from public.crm_crew_clock k2 where k2.job_id = j.id and k2.crew_id = w.id and k2.out_at is not null),
        'report', (select jsonb_build_object('hours', r.hours, 'amount', r.amount, 'unit', r.unit, 'note', r.note, 'approved', r.approved_at is not null)
                   from public.crm_crew_reports r where r.job_id = j.id and r.crew_id = w.id),
        'photos', (select count(*) from public.crm_crew_photos p where p.job_id = j.id and p.crew_id = w.id and p.uploaded)
      ) order by j.scheduled_at)
      from public.crew_jobs_for(k) m
      join public.crm_jobs j on j.id = m.job
      join public.crm_job_crew a on a.job_id = j.id and a.crew_id = w.id
      join public.crm_customers c on c.id = j.customer_id), '[]'::jsonb))
  from public.crm_crew w where w.key = k and w.active and length(k) = 32;
$$;

create or replace function public.crew_answer(k text, p_job uuid, p_in boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid; n int;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return false; end if;
  update public.crm_job_crew a set answer = case when p_in then 'in' else 'out' end, answered_at = now()
  where a.job_id = p_job and a.crew_id = who and a.answer is distinct from (case when p_in then 'in' else 'out' end)
    and exists (select 1 from public.crm_jobs j where j.id = p_job and j.status = 'Scheduled');
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.crm_notices (title, body, tag, path)
    select public.crew_first(w.name) || case when p_in then ' is in' else ' can''t make it' end, c.name || ', ' || public.crew_when(j.scheduled_at),
      'answer-' || p_job || who, '/admin/schedule?d=' || j.scheduled_at::date
    from public.crm_jobs j join public.crm_customers c on c.id = j.customer_id, public.crm_crew w where j.id = p_job and w.id = who;
  end if;
  return true;
end $$;

-- Returns '' when it worked, otherwise why not: 'day', 'busy:<customer>', 'closed' or 'off'.
create or replace function public.crew_clock(k text, p_job uuid, p_in boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare who uuid; other text; j record;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return 'off'; end if;
  perform pg_advisory_xact_lock(hashtext(who::text));
  if not p_in then
    update public.crm_crew_clock set out_at = now() where crew_id = who and job_id = p_job and out_at is null;
    return '';
  end if;
  select scheduled_at, status into j from public.crm_jobs where id = p_job;
  if j.status <> 'Scheduled' or exists (select 1 from public.crm_crew_reports where job_id = p_job and crew_id = who) then return 'closed'; end if;
  if j.scheduled_at::date <> (now() at time zone 'America/Chicago')::date then return 'day'; end if;
  if exists (select 1 from public.crm_crew_clock where crew_id = who and job_id = p_job and out_at is null) then return ''; end if;
  select c.name into other from public.crm_crew_clock x join public.crm_jobs y on y.id = x.job_id join public.crm_customers c on c.id = y.customer_id where x.crew_id = who and x.out_at is null;
  if other is not null then return 'busy:' || other; end if;
  insert into public.crm_crew_clock (job_id, crew_id) values (p_job, who);
  update public.crm_job_crew set answer = 'in', answered_at = now() where job_id = p_job and crew_id = who and answer is distinct from 'in';
  return '';
end $$;

create or replace function public.crew_report(k text, p_job uuid, p_hours numeric, p_amount numeric, p_unit text, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid; n int; clocked numeric;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return false; end if;
  update public.crm_crew_clock set out_at = now() where crew_id = who and job_id = p_job and out_at is null;
  select least(round((sum(extract(epoch from out_at - in_at)) / 3600)::numeric, 2), 999) into clocked from public.crm_crew_clock where crew_id = who and job_id = p_job;
  insert into public.crm_crew_reports (job_id, crew_id, hours, amount, unit, note, clock_hours)
  values (p_job, who, p_hours, p_amount, case when p_amount is null then null else p_unit end, nullif(left(trim(p_note), 1000), ''), clocked)
  on conflict (job_id, crew_id) do update
    set hours = excluded.hours, amount = excluded.amount, unit = excluded.unit, note = excluded.note, clock_hours = excluded.clock_hours, sent_at = now()
    where public.crm_crew_reports.approved_at is null;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.crm_notices (title, body, tag, path)
    select public.crew_first(w.name) || ' finished ' || c.name,
      trim_scale(p_hours) || case when p_hours = 1 then ' hour' else ' hours' end || case when p_amount is not null then ', ' || trim_scale(p_amount) || ' ' || p_unit else '' end || '. Tap to check it.',
      'report-' || p_job || who, '/admin/today'
    from public.crm_jobs j join public.crm_customers c on c.id = j.customer_id, public.crm_crew w where j.id = p_job and w.id = who;
  end if;
  return n = 1;
end $$;

-- Our server calls this every few minutes and right after a crew member taps
-- something. It adds any reminders that are due, then hands over what to send.
create or replace function public.crew_notices_claim(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare local timestamp := now() at time zone 'America/Chicago'; keys record; out jsonb;
begin
  select * into keys from public.crm_push_keys where send_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if keys is null then return null; end if;

  with due as (
    update public.crm_job_crew a set reminded_at = now()
    from public.crm_jobs j, public.crm_crew w
    where j.id = a.job_id and w.id = a.crew_id and w.active and a.reminded_at is null and a.answer is distinct from 'out'
      and j.status = 'Scheduled' and j.appointment_type is distinct from 'estimate'
      and j.scheduled_at <= local and j.scheduled_at > local - interval '30 minutes'
      and not exists (select 1 from public.crm_crew_clock x where x.job_id = a.job_id and x.crew_id = a.crew_id)
      and not exists (select 1 from public.crm_crew_reports r where r.job_id = a.job_id and r.crew_id = a.crew_id)
    returning a.crew_id, a.job_id)
  insert into public.crm_notices (crew_id, title, body, tag)
  select due.crew_id, 'Clock in when you get there', concat_ws(', ', replace(to_char(j.scheduled_at, 'FMHH12:MI AM'), ':00', ''), coalesce(c.address, c.name)), 'clock-' || due.job_id
  from due join public.crm_jobs j on j.id = due.job_id join public.crm_customers c on c.id = j.customer_id;

  with long as (
    update public.crm_crew_clock x set nudged_at = now() where x.out_at is null and x.nudged_at is null and x.in_at < now() - interval '8 hours' returning x.crew_id, x.job_id)
  insert into public.crm_notices (crew_id, title, body, tag)
  select long.crew_id, 'Still working?', 'You''ve been clocked in at ' || c.name || ' for 8 hours. Clock out if you''re done.', 'clock-' || long.job_id
  from long join public.crm_jobs j on j.id = long.job_id join public.crm_customers c on c.id = j.customer_id;

  with mine as (
    update public.crm_notices n set claimed_at = now()
    where n.id in (select id from public.crm_notices where claimed_at is null and created_at > now() - interval '12 hours' order by id limit 50 for update skip locked)
    returning n.*),
  phones as (
    select m.title, m.body, m.tag, m.path, p.id, p.endpoint, p.p256dh, p.auth from mine m join public.crm_crew_push p on p.crew_id = m.crew_id join public.crm_crew w on w.id = m.crew_id and w.active
    union all
    select m.title, m.body, m.tag, m.path, p.id, p.endpoint, p.p256dh, p.auth from mine m cross join public.crm_admin_push p where m.crew_id is null)
  select jsonb_agg(to_jsonb(phones)) into out from phones;
  delete from public.crm_notices where created_at < now() - interval '14 days';
  if out is null then return '{"send": []}'::jsonb; end if;
  return jsonb_build_object('public_key', keys.public_key, 'private_key', keys.private_key, 'send', out);
end $$;

-- Phones that turned notifications off.
create or replace function public.crew_push_gone(p_token text, p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.crm_push_keys where send_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')) then return; end if;
  delete from public.crm_crew_push where id = any(p_ids);
  delete from public.crm_admin_push where id = any(p_ids);
end $$;

revoke all on function public.crew_answer(text, uuid, boolean), public.crew_clock(text, uuid, boolean), public.crew_notices_claim(text), public.crew_push_gone(text, uuid[]) from public;
grant execute on function public.crew_answer(text, uuid, boolean), public.crew_clock(text, uuid, boolean), public.crew_notices_claim(text), public.crew_push_gone(text, uuid[]) to anon, authenticated;
