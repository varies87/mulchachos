-- Harrison's checklist. He adds to it, and so does Jarvis. Run after crew-visits.sql.
create table if not exists public.crm_todos (
  id uuid primary key default gen_random_uuid(),
  what text not null check (length(trim(what)) between 1 and 300),
  due_on date,
  due_time time,               -- Dallas time. Without one he hears about it at 8 AM.
  customer_id uuid references public.crm_customers(id) on delete set null,
  by_jarvis boolean not null default false,
  done_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists crm_todos_open on public.crm_todos(due_on) where done_at is null;
alter table public.crm_todos enable row level security;
drop policy if exists crm_todos_admin on public.crm_todos;
create policy crm_todos_admin on public.crm_todos for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.crew_notices_claim(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare local timestamp := now() at time zone 'America/Chicago'; keys record; out jsonb;
begin
  select * into keys from public.crm_push_keys where send_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if keys is null then return null; end if;

  -- To-dos that just came due: at the time he gave, or 8 AM.
  with due as (
    update public.crm_todos t set reminded_at = now()
    where t.done_at is null and t.reminded_at is null and t.due_on is not null
      and t.due_on + coalesce(t.due_time, time '08:00') <= local
      and t.due_on + coalesce(t.due_time, time '08:00') > local - interval '12 hours'
      and t.created_at at time zone 'America/Chicago' < t.due_on + coalesce(t.due_time, time '08:00')
    returning t.what)
  insert into public.crm_notices (title, body, tag, path)
  select case when count(*) = 1 then 'To do' else count(*) || ' things to do' end, left(string_agg(what, ', '), 300), 'todo-' || local::date, '/admin/today?todo=1'
  from due having count(*) > 0;

  with due as (
    update public.crm_job_crew a set reminded_at = now()
    from public.crm_jobs j, public.crm_crew w
    where j.id = a.job_id and w.id = a.crew_id and w.active and a.reminded_at is null and a.answer is distinct from 'out'
      and j.status = 'Scheduled' and j.appointment_type is distinct from 'estimate'
      and j.scheduled_at <= local and j.scheduled_at > local - interval '30 minutes'
      and not exists (select 1 from public.crm_crew_clock x where x.job_id = a.job_id and x.crew_id = a.crew_id)
      and not exists (select 1 from public.crm_crew_reports r where r.job_id = a.job_id and r.crew_id = a.crew_id and not r.visit)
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
