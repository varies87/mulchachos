-- What each crew member has made, and what Harrison still owes him. Run after todos.sql.
alter table public.crm_labor add column if not exists crew_id uuid references public.crm_crew(id) on delete set null;
alter table public.crm_labor add column if not exists paid_at timestamptz;
create index if not exists crm_labor_owed on public.crm_labor(crew_id) where paid_at is null;

-- Hours come in by name from a few places. Tie them to the person: his full name, or a first name only one of them has.
create or replace function public.labor_worker() returns trigger language plpgsql set search_path = '' as $$
declare hits uuid[]; n text := lower(trim(new.worker));
begin
  select array_agg(id) into hits from public.crm_crew where lower(trim(name)) = n;
  if hits is null and n <> '' then select array_agg(id) into hits from public.crm_crew where lower(split_part(trim(name), ' ', 1)) = n; end if;
  new.crew_id := case when array_length(hits, 1) = 1 then hits[1] end;
  if new.crew_id is not null then select name into new.worker from public.crm_crew where id = new.crew_id; end if; -- one spelling per person
  return new;
end $$;
drop trigger if exists crm_labor_worker on public.crm_labor;
create trigger crm_labor_worker before insert or update of worker on public.crm_labor for each row execute function public.labor_worker();
revoke all on function public.labor_worker() from public, anon, authenticated;
update public.crm_labor set worker = worker where crew_id is null;

create or replace function public.crew_home(k text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', w.name,
    'rate', 20, -- same as the default on crm_labor
    -- Everything he has made and not been paid for: approved lines, plus what he sent in that is still being checked.
    'owed', (select coalesce(sum(l.hours * l.rate), 0) from public.crm_labor l where l.crew_id = w.id and l.paid_at is null)
          + (select coalesce(sum(r.hours * 20), 0) from public.crm_crew_reports r where r.crew_id = w.id and r.approved_at is null),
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
        'report', (select jsonb_build_object('hours', r.hours, 'amount', r.amount, 'unit', r.unit, 'note', r.note, 'approved', r.approved_at is not null,
                     'pay', case when r.approved_at is null then r.hours * 20 else p.pay end, 'paid', coalesce(p.paid, false))
                   from public.crm_crew_reports r
                   left join lateral (select sum(l.hours * l.rate) pay, bool_and(l.paid_at is not null) paid from public.crm_labor l
                     where l.job_id = r.job_id and l.crew_id = r.crew_id and (l.work_date is not null) = r.visit) p on true
                   where r.job_id = j.id and r.crew_id = w.id and r.visit = (j.appointment_type is not distinct from 'estimate')),
        'photos', (select count(*) from public.crm_crew_photos p where p.job_id = j.id and p.crew_id = w.id and p.uploaded and p.visit = (j.appointment_type is not distinct from 'estimate'))
      ) order by j.scheduled_at)
      from public.crew_jobs_for(k) m
      join public.crm_jobs j on j.id = m.job
      join public.crm_job_crew a on a.job_id = j.id and a.crew_id = w.id
      join public.crm_customers c on c.id = j.customer_id), '[]'::jsonb))
  from public.crm_crew w where w.key = k and w.active and length(k) = 32;
$$;
