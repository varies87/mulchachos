-- "Remind me about mulch in the spring" signups, plus the unanswered-request nudge.
-- Additive. Visitors can add an email and nothing else; only admins can read the list.
create table if not exists spring_reminders (
  id              uuid primary key default gen_random_uuid(),
  email           text not null check (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  source          text check (length(source) <= 80),
  created_at      timestamptz not null default now(),
  reminded_at     timestamptz,
  unsubscribed_at timestamptz
);
create unique index if not exists spring_reminders_email on spring_reminders (lower(email));
alter table spring_reminders enable row level security;
create policy spring_reminders_public_insert on spring_reminders for insert to anon, authenticated
  with check (reminded_at is null and unsubscribed_at is null);
create policy spring_reminders_admin on spring_reminders for all to authenticated using (is_admin()) with check (is_admin());

alter table estimate_requests add column if not exists nudged_at timestamptz;

-- Counts requests still marked "new" after two hours, and stamps them so the same
-- request is raised at most every four hours however often this is called.
-- Returns only a count and an age, never anyone's details.
create or replace function claim_request_nudge() returns table (waiting int, oldest_hours int)
language sql security definer set search_path = public as $$
  with hit as (
    update estimate_requests set nudged_at = now()
    where status = 'new' and created_at < now() - interval '2 hours'
      and (nudged_at is null or nudged_at < now() - interval '4 hours')
    returning created_at)
  select count(*)::int, coalesce(max(extract(epoch from now() - created_at) / 3600), 0)::int from hit;
$$;
revoke all on function claim_request_nudge() from public;
grant execute on function claim_request_nudge() to anon, authenticated;
