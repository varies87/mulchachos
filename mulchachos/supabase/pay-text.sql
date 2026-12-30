-- Texting a customer for payment, and a nudge if it hasn't come in. Run after crew-pay.sql.
alter table public.crm_jobs add column if not exists pay_texts date[] not null default '{}'; -- the days he asked, oldest first
alter table public.crm_jobs add column if not exists pay_reminded_for date;                 -- the ask he was last reminded about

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

  -- Three days after he texted someone for payment, at 9 AM, if it still isn't marked paid. Once per text.
  with late as (
    update public.crm_jobs j set pay_reminded_for = j.pay_texts[cardinality(j.pay_texts)]
    from public.crm_customers c
    where c.id = j.customer_id and j.status = 'Completed' and not j.paid and cardinality(j.pay_texts) > 0
      and j.pay_reminded_for is distinct from j.pay_texts[cardinality(j.pay_texts)]
      and j.pay_texts[cardinality(j.pay_texts)] + 3 + time '09:00' <= local
      and j.pay_texts[cardinality(j.pay_texts)] + 3 + time '09:00' > local - interval '12 hours'
    returning c.name, j.price)
  insert into public.crm_notices (title, body, tag, path)
  select case when count(*) = 1 then 'Not paid yet' else count(*) || ' people haven''t paid yet' end,
    left(string_agg(name || coalesce(' $' || replace(to_char(price, 'FM999,990.00'), '.00', ''), ''), ', '), 200) || '. A reminder text is ready.', 'pay-' || local::date, '/admin/today#unpaid'
  from late having count(*) > 0;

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
