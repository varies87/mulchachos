-- Crew links. Each worker has one private link, no sign-in. The link can only
-- reach the functions below, which return that worker's own jobs and never a
-- price, a payment, private notes, or any other customer.

create table if not exists public.crm_crew (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  key text not null unique default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true,
  opened_at timestamptz,    -- first time he opened the link
  installed_at timestamptz, -- first time he opened it from his home screen
  created_at timestamptz not null default now()
);
create table if not exists public.crm_job_crew (
  job_id uuid not null references public.crm_jobs(id) on delete cascade,
  crew_id uuid not null references public.crm_crew(id) on delete cascade,
  primary key (job_id, crew_id)
);
create index if not exists crm_job_crew_crew on public.crm_job_crew(crew_id);

-- What a worker sends when he's done. Nothing reaches the job until Harrison approves it.
create table if not exists public.crm_crew_reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.crm_jobs(id) on delete cascade,
  crew_id uuid not null references public.crm_crew(id) on delete cascade,
  hours numeric(5,2) not null check (hours > 0 and hours <= 24),
  amount numeric(7,2) check (amount >= 0 and amount <= 5000),
  unit text check (unit in ('bags', 'yards')),
  note text check (length(note) <= 1000),
  sent_at timestamptz not null default now(),
  approved_at timestamptz,
  unique (job_id, crew_id)
);
create table if not exists public.crm_crew_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.crm_jobs(id) on delete cascade,
  crew_id uuid not null references public.crm_crew(id) on delete cascade,
  path text not null unique,
  uploaded boolean not null default false,
  created_at timestamptz not null default now()
);
-- Written by Harrison for the crew. The only notes they see.
alter table public.crm_jobs add column if not exists crew_note text;

alter table public.crm_crew enable row level security;
alter table public.crm_job_crew enable row level security;
alter table public.crm_crew_reports enable row level security;
alter table public.crm_crew_photos enable row level security;
create policy crm_crew_admin on public.crm_crew for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crm_job_crew_admin on public.crm_job_crew for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crm_crew_reports_admin on public.crm_crew_reports for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crm_crew_photos_admin on public.crm_crew_photos for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- The one rule for which jobs a link can reach: his, booked, from a week back to two weeks out.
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
      (j.status = 'Scheduled' and j.scheduled_at::date >= (now() at time zone 'America/Chicago')::date - 7)
      or (j.status = 'Completed' and j.scheduled_at::date >= (now() at time zone 'America/Chicago')::date - 1)
    );
$$;
revoke all on function public.crew_jobs_for(text) from public, anon, authenticated;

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
        'report', (select jsonb_build_object('hours', r.hours, 'amount', r.amount, 'unit', r.unit, 'note', r.note, 'approved', r.approved_at is not null)
                   from public.crm_crew_reports r where r.job_id = j.id and r.crew_id = w.id),
        'photos', (select count(*) from public.crm_crew_photos p where p.job_id = j.id and p.crew_id = w.id and p.uploaded)
      ) order by j.scheduled_at)
      from public.crew_jobs_for(k) m
      join public.crm_jobs j on j.id = m.job
      join public.crm_customers c on c.id = j.customer_id), '[]'::jsonb))
  from public.crm_crew w where w.key = k and w.active and length(k) = 32;
$$;

-- He opened it. Separate from crew_home so a link preview doesn't count.
create or replace function public.crew_opened(k text, from_home boolean) returns void
language sql security definer set search_path = '' as $$
  update public.crm_crew set opened_at = coalesce(opened_at, now()),
    installed_at = case when from_home then coalesce(installed_at, now()) else installed_at end
  where key = k and active and (opened_at is null or (from_home and installed_at is null));
$$;

create or replace function public.crew_report(k text, p_job uuid, p_hours numeric, p_amount numeric, p_unit text, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid; n int;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return false; end if;
  insert into public.crm_crew_reports (job_id, crew_id, hours, amount, unit, note)
  values (p_job, who, p_hours, p_amount, case when p_amount is null then null else p_unit end, nullif(left(trim(p_note), 1000), ''))
  on conflict (job_id, crew_id) do update
    set hours = excluded.hours, amount = excluded.amount, unit = excluded.unit, note = excluded.note, sent_at = now()
    where public.crm_crew_reports.approved_at is null;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- A one-time place to put one photo. At most 12 per worker per job.
create or replace function public.crew_photo_slot(k text, p_job uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare who uuid; spot text;
begin
  select crew into who from public.crew_jobs_for(k) where job = p_job;
  if who is null then return null; end if;
  perform pg_advisory_xact_lock(hashtext(who::text));
  delete from public.crm_crew_photos where job_id = p_job and crew_id = who and not uploaded and created_at < now() - interval '15 minutes';
  if (select count(*) from public.crm_crew_photos where job_id = p_job and crew_id = who) >= 12 then return null; end if;
  spot := p_job || '/crew-' || gen_random_uuid() || '.jpg';
  insert into public.crm_crew_photos (job_id, crew_id, path) values (p_job, who, spot);
  return spot;
end $$;

create or replace function public.crew_photo_done(k text, p_path text) returns void
language sql security definer set search_path = '' as $$
  update public.crm_crew_photos p set uploaded = true
  from public.crm_crew w where w.id = p.crew_id and w.key = k and w.active and p.path = p_path;
$$;

create or replace function public.crew_photo_open(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crm_crew_photos where path = p_path and not uploaded and created_at > now() - interval '15 minutes');
$$;

revoke all on function public.crew_home(text), public.crew_opened(text, boolean), public.crew_report(text, uuid, numeric, numeric, text, text),
  public.crew_photo_slot(text, uuid), public.crew_photo_done(text, text), public.crew_photo_open(text) from public;
grant execute on function public.crew_home(text), public.crew_opened(text, boolean), public.crew_report(text, uuid, numeric, numeric, text, text),
  public.crew_photo_slot(text, uuid), public.crew_photo_done(text, text), public.crew_photo_open(text) to anon, authenticated;

create policy job_photos_crew_write on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'job-photos' and public.crew_photo_open(name));
