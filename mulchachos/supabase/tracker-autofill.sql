-- Copies each new website request into the tracker (crm_customers + crm_jobs).
-- Run after tracker.sql. Matches repeat customers by phone or email. Skips
-- manual orders and Harrison's own test submissions. Wrapped so a tracker
-- problem can never block a customer's request from going through.

alter table crm_jobs add column if not exists request_id uuid unique;

create or replace function crm_from_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  digits text := right(regexp_replace(coalesce(new.phone, new.contact, ''), '\D', '', 'g'), 10);
  mail text := lower(nullif(trim(coalesce(new.email, '')), ''));
  mat text;
  det text;
  note text;
begin
  begin
    if coalesce(new.source, 'website') <> 'website' or mail = '27harth@gmail.com' then
      return new;
    end if;

    select id into cid from crm_customers
     where (length(digits) = 10 and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = digits)
        or (mail is not null and lower(email) = mail)
     order by created_at limit 1;

    if cid is null then
      insert into crm_customers (name, phone, email, address, zip, lead_source, notes)
      values (coalesce(nullif(trim(new.name), ''), 'Unknown'),
              coalesce(new.phone, new.contact), new.email, new.address, new.zip, 'Website',
              'Website request ' || to_char(new.created_at at time zone 'America/Chicago', 'FMMM/FMDD/YYYY') || '.')
      returning id into cid;
    end if;

    mat := case when new.material_name ilike '%mulch%' then 'Mulch'
                when new.material_name is null then 'Other' else 'Rock' end;
    det := coalesce(new.material_name, 'Material not picked')
        || case when new.square_feet is not null then ', ' || new.square_feet::text || ' sq ft' else '' end
        || case when new.depth_inches is not null then ' at ' || new.depth_inches::text || '"' else '' end
        || case when new.weed_fabric then ', + weed fabric' else '' end;
    note := 'Website request ' || to_char(new.created_at at time zone 'America/Chicago', 'FMMM/FMDD/YYYY')
         || case when coalesce(new.estimated_total, new.estimate_total) is null
                 then ', no estimate (did not use the estimator).' else '.' end
         || case when nullif(trim(coalesce(new.notes, '')), '') is not null then ' They wrote: ' || trim(new.notes) else '' end
         || case when coalesce(array_length(new.photo_paths, 1), 0) > 0
                 then ' ' || array_length(new.photo_paths, 1)::text || ' photos in the website admin.' else '' end;

    insert into crm_jobs (customer_id, material, detail, price, status, notes, request_id)
    values (cid, mat, det, coalesce(new.estimated_total, new.estimate_total), 'Quoted', note, new.id)
    on conflict (request_id) do nothing;
  exception when others then
    raise warning 'crm_from_request failed: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists crm_from_request_trg on estimate_requests;
create trigger crm_from_request_trg after insert on estimate_requests
  for each row execute function crm_from_request();
