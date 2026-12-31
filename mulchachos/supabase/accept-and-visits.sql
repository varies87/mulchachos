-- 1. A customer can accept a quote from its page.
-- 2. An estimate visit and the job it leads to each keep their own time and crew.
-- Run after quote-page.sql and crew-visits.sql. Safe to run again.
alter table public.crm_quotes add column if not exists accepted_at timestamptz;
-- Set on a row that is only the visit for another job. It goes away once the visit is approved.
alter table public.crm_jobs add column if not exists visit_for uuid references public.crm_jobs(id) on delete cascade;
create index if not exists crm_jobs_visit_for on public.crm_jobs(visit_for) where visit_for is not null;

-- Move a visit off a job and onto its own row, with whoever was sent and anything they turned in.
create or replace function public.split_visit(p_job uuid, p_at timestamp) returns void
language plpgsql security definer set search_path = '' as $$
declare child uuid; past boolean := p_at <= (now() at time zone 'America/Chicago');
begin
  if past then update public.crm_jobs set visited_on = coalesce(visited_on, p_at::date) where id = p_job; end if;
  -- Over, and nobody on the crew went: there is nothing left to keep but the date.
  if past and not exists (select 1 from public.crm_job_crew where job_id = p_job) then return; end if;
  insert into public.crm_jobs (customer_id, status, material, detail, scheduled_at, appointment_type, crew_note, visit_for)
  select customer_id, 'Quoted', material, detail, p_at, 'estimate', crew_note, id from public.crm_jobs where id = p_job
  returning id into child;
  update public.crm_job_crew set job_id = child where job_id = p_job;
  update public.crm_crew_reports set job_id = child where job_id = p_job and visit and approved_at is null;
  update public.crm_crew_photos set job_id = child where job_id = p_job and visit;
  update public.crm_jobs set crew_note = null where id = p_job;
end $$;
revoke all on function public.split_visit(uuid, timestamp) from public, anon, authenticated;

create or replace function public.crm_keep_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visit_for is not null then
    -- Taken off the calendar. Nothing was turned in, so there is nothing to keep.
    if new.scheduled_at is null and not exists (select 1 from public.crm_crew_reports where job_id = new.id) then
      delete from public.crm_jobs where id = new.id;
    end if;
    return null;
  end if;
  if old.appointment_type is distinct from 'estimate' or old.scheduled_at is null then return null; end if;
  -- Booked as a job at another time, or accepted with no time yet. The same time means it was only labeled wrong.
  if (new.appointment_type = 'job' and new.scheduled_at is not null and new.scheduled_at <> old.scheduled_at)
     or (new.scheduled_at is null and old.status = 'Quoted' and new.status = 'Scheduled') then
    perform public.split_visit(new.id, old.scheduled_at);
  end if;
  return null;
end $$;
revoke all on function public.crm_keep_visit() from public, anon, authenticated;
-- Named to run before crm_jobs_time_moved, so the crew's answers move with the visit.
drop trigger if exists crm_jobs_keep_visit on public.crm_jobs;
create trigger crm_jobs_keep_visit after update of scheduled_at, appointment_type on public.crm_jobs
  for each row when (old.scheduled_at is distinct from new.scheduled_at or old.appointment_type is distinct from new.appointment_type)
  execute function public.crm_keep_visit();

create or replace function public.approve_visit(p_job uuid, p_reports uuid[], p_price numeric) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare n int; day date; facts text; parent uuid; target uuid; today date := (now() at time zone 'America/Chicago')::date;
begin
  if not public.is_admin() then return false; end if;
  select least(coalesce(scheduled_at::date, today), today), visit_for into day, parent from public.crm_jobs where id = p_job for update;
  target := coalesce(parent, p_job); -- the job the visit was for
  update public.crm_crew_reports set approved_at = now() where job_id = p_job and id = any(p_reports) and visit and approved_at is null;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;

  insert into public.crm_labor (job_id, worker, hours, work_date)
  select target, w.name, r.hours, day from public.crm_crew_reports r join public.crm_crew w on w.id = r.crew_id where r.job_id = p_job and r.id = any(p_reports) and r.visit;

  insert into public.crm_job_photos (job_id, path, kind)
  select target, p.path, 'before' from public.crm_crew_photos p
  where p.job_id = p_job and p.visit and p.uploaded and not exists (select 1 from public.crm_job_photos h where h.path = p.path);

  select string_agg(split_part(trim(w.name), ' ', 1) || '''s visit, ' || to_char(day, 'FMMon FMDD') || ':'
      || case when r.amount is not null then ' About ' || trim_scale(r.amount) || ' ' || r.unit || '.' else '' end || coalesce(' ' || r.note, ''), E'\n')
    into facts from public.crm_crew_reports r join public.crm_crew w on w.id = r.crew_id
    where r.job_id = p_job and r.id = any(p_reports) and r.visit and (r.amount is not null or r.note is not null);

  if parent is not null then
    -- The job is already booked. It gets the date, notes and photos, and keeps its own price and time.
    update public.crm_jobs set visited_on = day, quote_notes = nullif(concat_ws(E'\n', nullif(quote_notes, ''), facts), ''), price = coalesce(price, p_price) where id = parent;
    update public.crm_crew_reports r set job_id = parent where r.job_id = p_job and r.visit
      and not exists (select 1 from public.crm_crew_reports o where o.job_id = parent and o.crew_id = r.crew_id and o.visit);
    update public.crm_crew_photos set job_id = parent where job_id = p_job and visit;
    delete from public.crm_jobs where id = p_job;
    return true;
  end if;

  update public.crm_jobs set visited_on = day, quote_notes = nullif(concat_ws(E'\n', nullif(quote_notes, ''), facts), ''),
    price = coalesce(p_price, price), quote_anchor = case when p_price is not null then today else quote_anchor end where id = p_job;
  -- Only a visit leaves the calendar. If he already booked it as a job, that stays.
  delete from public.crm_job_crew a using public.crm_jobs j where j.id = p_job and a.job_id = j.id and j.appointment_type = 'estimate';
  update public.crm_jobs set status = 'Quoted', scheduled_at = null, appointment_type = null, remind_on = null where id = p_job and appointment_type = 'estimate';
  return true;
end $$;
revoke all on function public.approve_visit(uuid, uuid[], numeric) from public, anon;
grant execute on function public.approve_visit(uuid, uuid[], numeric) to authenticated;

-- 'open', 'accepted', 'changed' (a newer quote replaced it) or 'closed' (the job is finished, lost or gone).
create or replace function public.quote_state(q public.crm_quotes) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when q.accepted_at is not null then 'accepted'
    when j.id is null or j.status in ('Completed', 'Cancelled') then 'closed'
    when exists (select 1 from public.crm_quotes n where n.job_id = q.job_id and n.created_at > q.created_at) then 'changed'
    else 'open' end
  from (select 1) one left join public.crm_jobs j on j.id = q.job_id;
$$;
revoke all on function public.quote_state(public.crm_quotes) from public, anon, authenticated;

create or replace function public.quote_view(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'date', (q.created_at at time zone 'America/Chicago')::date, 'name', c.name, 'address', c.address,
    'title', q.title, 'intro', q.intro, 'notes', q.notes, 'items', q.items, 'total', q.total,
    'state', public.quote_state(q),
    'booked', (select j.scheduled_at::date from public.crm_jobs j where j.id = q.job_id and j.status = 'Scheduled' and j.appointment_type is distinct from 'estimate'
               and j.scheduled_at::date >= (now() at time zone 'America/Chicago')::date))
  from public.crm_quotes q join public.crm_customers c on c.id = q.customer_id
  where length(k) = 24 and q.key = k and jsonb_array_length(q.items) > 0;
$$;
revoke all on function public.quote_view(text) from public;
grant execute on function public.quote_view(text) to anon, authenticated;

-- The customer said yes. Returns the quote's state afterwards, or null for a dead link. A second tap changes nothing.
create or replace function public.quote_accept(k text) returns text
language plpgsql security definer set search_path = '' as $$
declare q public.crm_quotes; j record; state text; who text;
begin
  if length(k) <> 24 then return null; end if;
  select * into q from public.crm_quotes where key = k for update;
  if q.id is null then return null; end if;
  if q.job_id is not null then perform 1 from public.crm_jobs where id = q.job_id for update; end if;
  state := public.quote_state(q);
  if state <> 'open' then return state; end if;

  update public.crm_quotes set accepted_at = now() where id = q.id;
  select status, scheduled_at, appointment_type into j from public.crm_jobs where id = q.job_id;
  if j.status = 'Scheduled' and j.appointment_type is distinct from 'estimate' then
    update public.crm_jobs set price = coalesce(price, q.total) where id = q.job_id; -- he had booked it already
  else
    if j.status = 'Scheduled' then update public.crm_jobs set status = 'Quoted' where id = q.job_id; end if;
    update public.crm_jobs set status = 'Scheduled', price = q.total, scheduled_at = null, appointment_type = null, remind_on = null, text_draft = null where id = q.job_id;
    j.scheduled_at := null;
  end if;
  select name into who from public.crm_customers where id = q.customer_id;
  insert into public.crm_notices (title, body, tag, path)
  values (who || ' said yes', '$' || replace(to_char(q.total, 'FM999,999,990.00'), '.00', '') || '. ' || case when j.scheduled_at is null then 'Tap to set a time.' else 'Booked for ' || public.crew_when(j.scheduled_at) || '.' end,
    'accept-' || q.id, '/admin/schedule' || case when j.scheduled_at is null then '#needs' else '?d=' || j.scheduled_at::date end);
  return 'accepted';
end $$;
revoke all on function public.quote_accept(text) from public;
grant execute on function public.quote_accept(text) to anon, authenticated;
