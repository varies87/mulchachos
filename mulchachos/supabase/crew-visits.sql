-- What a crew member sends in from an estimate visit. Run after crew-estimates.sql. A visit is not a job: no clock, one
-- hour of pay every time, and approving it leaves the customer an open quote.
alter table public.crm_crew_reports add column if not exists visit boolean not null default false;
alter table public.crm_crew_photos add column if not exists visit boolean not null default false;
alter table public.crm_jobs add column if not exists visited_on date;  -- a Mulchacho has been out to measure it
alter table public.crm_labor add column if not exists work_date date;  -- set when it isn't the day of the job
-- The same person can measure it and later do the work.
alter table public.crm_crew_reports drop constraint if exists crm_crew_reports_job_id_crew_id_key;
create unique index if not exists crm_crew_reports_once on public.crm_crew_reports(job_id, crew_id, visit);

create or replace function public.crew_jobs_for(k text) returns table (crew uuid, job uuid)
language sql stable security definer set search_path = '' as $$
  select w.id, j.id
  from public.crm_crew w
  join public.crm_job_crew a on a.crew_id = w.id
  join public.crm_jobs j on j.id = a.job_id
  where w.key = k and w.active and length(k) = 32
    and j.scheduled_at is not null
    and j.scheduled_at::date <= (now() at time zone 'America/Chicago')::date + 14
    and (
      ((j.status = 'Scheduled' or (j.status = 'Quoted' and j.appointment_type = 'estimate')) and j.scheduled_at::date >= (now() at time zone 'America/Chicago')::date - 7)
      or (j.status = 'Completed' and j.scheduled_at::date >= (now() at time zone 'America/Chicago')::date - 1)
    );
$$;

create or replace function public.crew_home(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', w.name,
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id,
        'kind', case when j.appointment_type = 'estimate' then 'estimate' else 'job' end,
        'estimate', j.appointment_type is not distinct from 'estimate', -- read by the version before this one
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
                   from public.crm_crew_reports r where r.job_id = j.id and r.crew_id = w.id and r.visit = (j.appointment_type is not distinct from 'estimate')),
        'photos', (select count(*) from public.crm_crew_photos p where p.job_id = j.id and p.crew_id = w.id and p.uploaded and p.visit = (j.appointment_type is not distinct from 'estimate'))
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
    and exists (select 1 from public.crm_jobs j where j.id = p_job and (j.status = 'Scheduled' or (j.status = 'Quoted' and j.appointment_type = 'estimate')));
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.crm_notices (title, body, tag, path)
    select public.crew_first(w.name) || case when p_in then ' is in' else ' can''t make it' end, case when j.appointment_type = 'estimate' then 'Estimate for ' else '' end || c.name || ', ' || public.crew_when(j.scheduled_at),
      'answer-' || p_job || who, '/admin/schedule?d=' || j.scheduled_at::date
    from public.crm_jobs j join public.crm_customers c on c.id = j.customer_id, public.crm_crew w where j.id = p_job and w.id = who;
  end if;
  return true;
end $$;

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
  select scheduled_at, status, appointment_type into j from public.crm_jobs where id = p_job;
  if j.status <> 'Scheduled' or j.appointment_type is not distinct from 'estimate' or exists (select 1 from public.crm_crew_reports where job_id = p_job and crew_id = who and not visit) then return 'closed'; end if;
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
declare who uuid; n int; clocked numeric; est boolean;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return false; end if;
  select appointment_type is not distinct from 'estimate' into est from public.crm_jobs where id = p_job;
  if est then p_hours := 1; end if; -- a visit always pays one hour
  update public.crm_crew_clock set out_at = now() where crew_id = who and job_id = p_job and out_at is null;
  select least(round((sum(extract(epoch from out_at - in_at)) / 3600)::numeric, 2), 999) into clocked from public.crm_crew_clock where crew_id = who and job_id = p_job;
  insert into public.crm_crew_reports (job_id, crew_id, hours, amount, unit, note, clock_hours, visit)
  values (p_job, who, p_hours, p_amount, case when p_amount is null then null else p_unit end, nullif(left(trim(p_note), 1000), ''), clocked, est)
  on conflict (job_id, crew_id, visit) do update
    set hours = excluded.hours, amount = excluded.amount, unit = excluded.unit, note = excluded.note, clock_hours = excluded.clock_hours, sent_at = now()
    where public.crm_crew_reports.approved_at is null;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.crm_notices (title, body, tag, path)
    select public.crew_first(w.name) || case when est then ' finished the estimate for ' else ' finished ' end || c.name,
      case when est then '' else trim_scale(p_hours) || case when p_hours = 1 then ' hour' else ' hours' end end || case when p_amount is not null then case when est then 'About ' else ', ' end || trim_scale(p_amount) || ' ' || p_unit else '' end || case when est and p_amount is null then 'Tap to see his notes.' else '. Tap to check it.' end,
      'report-' || p_job || who, '/admin/today'
    from public.crm_jobs j join public.crm_customers c on c.id = j.customer_id, public.crm_crew w where j.id = p_job and w.id = who;
  end if;
  return n = 1;
end $$;

create or replace function public.crew_photo_slot(k text, p_job uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare who uuid; spot text; est boolean;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return null; end if;
  select appointment_type is not distinct from 'estimate' into est from public.crm_jobs where id = p_job;
  perform pg_advisory_xact_lock(hashtext(who::text));
  delete from public.crm_crew_photos where job_id = p_job and crew_id = who and not uploaded and created_at < now() - interval '15 minutes';
  if (select count(*) from public.crm_crew_photos where job_id = p_job and crew_id = who and visit = est) >= 12 then return null; end if;
  spot := p_job || '/crew-' || gen_random_uuid() || '.jpg';
  insert into public.crm_crew_photos (job_id, crew_id, path, visit) values (p_job, who, spot, est);
  return spot;
end $$;

-- Harrison approves a visit: pay the hour, keep the notes and photos for the
-- quote, and take it off the calendar. All of it happens or none of it does.
create or replace function public.approve_visit(p_job uuid, p_reports uuid[], p_price numeric) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare n int; day date; facts text; today date := (now() at time zone 'America/Chicago')::date;
begin
  if not public.is_admin() then return false; end if;
  select least(coalesce(scheduled_at::date, today), today) into day from public.crm_jobs where id = p_job for update;
  update public.crm_crew_reports set approved_at = now() where job_id = p_job and id = any(p_reports) and visit and approved_at is null;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;

  insert into public.crm_labor (job_id, worker, hours, work_date)
  select p_job, w.name, r.hours, day from public.crm_crew_reports r join public.crm_crew w on w.id = r.crew_id where r.job_id = p_job and r.id = any(p_reports) and r.visit;

  insert into public.crm_job_photos (job_id, path, kind)
  select p_job, p.path, 'before' from public.crm_crew_photos p
  where p.job_id = p_job and p.visit and p.uploaded and not exists (select 1 from public.crm_job_photos h where h.path = p.path);

  select string_agg(split_part(trim(w.name), ' ', 1) || '''s visit, ' || to_char(day, 'FMMon FMDD') || ':'
      || case when r.amount is not null then ' About ' || trim_scale(r.amount) || ' ' || r.unit || '.' else '' end || coalesce(' ' || r.note, ''), E'\n')
    into facts from public.crm_crew_reports r join public.crm_crew w on w.id = r.crew_id
    where r.job_id = p_job and r.id = any(p_reports) and r.visit and (r.amount is not null or r.note is not null);

  update public.crm_jobs set visited_on = day, quote_notes = nullif(concat_ws(E'\n', nullif(quote_notes, ''), facts), ''),
    price = coalesce(p_price, price), quote_anchor = case when p_price is not null then today else quote_anchor end where id = p_job;
  -- Only a visit leaves the calendar. If he already booked it as a job, that stays.
  delete from public.crm_job_crew a using public.crm_jobs j where j.id = p_job and a.job_id = j.id and j.appointment_type = 'estimate';
  update public.crm_jobs set status = 'Quoted', scheduled_at = null, appointment_type = null, remind_on = null where id = p_job and appointment_type = 'estimate';
  return true;
end $$;
revoke all on function public.approve_visit(uuid, uuid[], numeric) from public, anon;
grant execute on function public.approve_visit(uuid, uuid[], numeric) to authenticated;
