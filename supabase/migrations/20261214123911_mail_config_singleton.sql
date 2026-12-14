-- Production enforces a predicate on every UPDATE, including singleton tables.
create or replace function private.dispatch_customer_mail() returns void language plpgsql set search_path='' as $$
declare url text; proof text;
begin
 select endpoint into url from private.mail_config where singleton;
 if url is null or not exists(select from private.reminder_due(now())) then return; end if;
 proof:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 update private.mail_config set nonce_hash=private.fingerprint(proof),expires=now()+interval '100 seconds' where singleton;
 perform net.http_post(url:=url,body:=jsonb_build_object('proof',proof),timeout_milliseconds:=100000);
end $$;
revoke all on function private.dispatch_customer_mail() from public,anon,authenticated,service_role;

create or replace function private.mail_worker(act text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare row_mail record; secret text; delivery uuid;
begin
 if not exists(select from private.mail_config where nonce_hash=private.fingerprint(d->>'proof') and expires>now()) then
   raise exception 'access_denied' using errcode='42501'; end if;
 if act='check' then
   update private.mail_config set last_check=now(),ready=(d->>'ready')::boolean where singleton and nonce_hash=private.fingerprint(d->>'proof');
   return 'true';
 elsif act='finish' then
   update private.customer_delivery set status=case when d->>'status'='sent' then 'sent' else 'uncertain' end
   where id=(d->>'id')::uuid and status='sending';
   return to_jsonb(found);
 elsif act='claim' then
   select e.id,e.title,e.customer_work,e.starts,c.email,s.days into row_mail
    from private.reminder_due(now()) s join private.agenda_events e on e.id=s.eid join private.customers c on c.id=e.customer_id
    where not e.cancelled and e.reminders and not c.archived order by e.starts limit 1 for update of e,c skip locked;
   if not found then return 'null'; end if;
   secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into private.customer_delivery(event_id,days,recipient_hash,link_hash)
    values(row_mail.id,row_mail.days,private.fingerprint(lower(btrim(row_mail.email))),private.fingerprint(secret))
    on conflict do nothing returning id into delivery;
   if not found then return 'null'; end if;
   return jsonb_build_object('id',delivery,'title',row_mail.title,'work',row_mail.customer_work,
    'starts',row_mail.starts,'days',row_mail.days,'email',btrim(row_mail.email),'token',secret);
 end if;
 raise exception 'invalid_action';
end $$;
