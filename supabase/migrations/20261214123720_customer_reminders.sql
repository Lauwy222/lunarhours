-- Customer bookings and their workshop job are one operation.
alter table private.agenda_events add column customer_work text not null default '' check(length(customer_work)<=1600),
 add column reminders boolean not null default true;

create function private.booking_order(eid uuid, actor_id uuid) returns void language plpgsql set search_path='' as $$
declare e private.agenda_events; w private.work_orders;
begin
 select * into e from private.agenda_events where id=eid for update;
 if not found or e.work_order_id is not null or e.cancelled or e.category='private' or
    (e.category='customer' and (e.customer_id is null or e.vehicle_id is null)) then return; end if;
 insert into private.work_orders(title,scope,owner_id,customer_id,vehicle_id,status,planned_minutes,due)
 values(e.title,e.customer_brief,coalesce(e.owner_id,actor_id),e.customer_id,e.vehicle_id,'planned',
  round(extract(epoch from(e.ends-e.starts))/60)::int,(e.ends at time zone 'Europe/Amsterdam')::date) returning * into w;
 update private.agenda_events set work_order_id=w.id where id=e.id;
 insert into private.order_history(order_id,actor,action,snapshot) values(w.id,actor_id,'create',to_jsonb(w)||jsonb_build_object('event_id',eid));
end $$;
revoke all on function private.booking_order(uuid,uuid) from public,anon,authenticated,service_role;

-- Preserve existing assignments and stock. Only fill unlinked upcoming work.
do $$
declare row_event record;
begin
 for row_event in select e.id,h.actor from private.agenda_events e
   join lateral (select actor from private.agenda_history where event_id=e.id and action='create' order by id limit 1) h on true
   where not e.cancelled and e.work_order_id is null and e.ends>now()
 loop perform private.booking_order(row_event.id,row_event.actor); end loop;
end $$;

create unique index customer_order_once on private.agenda_events(work_order_id)
 where category='customer' and work_order_id is not null and not cancelled;

alter function private.agenda_action(text,jsonb) rename to agenda_before_reminders;
revoke all on function private.agenda_before_reminders(text,jsonb) from public,anon,authenticated,service_role;
create function private.agenda_action(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid:=(p_data->>'id')::uuid; result jsonb; e private.agenda_events; w private.work_orders;
begin
 if p_action not in ('create','edit','cancel') then return private.agenda_before_reminders(p_action,p_data); end if;
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='edit' then
   select * into e from private.agenda_events where id=eid for update;
   if e.customer_id is not null and (e.starts is distinct from (p_data->>'starts')::timestamptz or
     e.ends is distinct from (p_data->>'ends')::timestamptz) then raise exception 'fixed_booking'; end if;
 end if;
 result:=private.agenda_before_reminders(p_action,p_data);
 if p_action<>'cancel' then
   update private.agenda_events set
    customer_work=case when customer_id is not null then coalesce(btrim(p_data->>'customer_work'),customer_work) else '' end,
    reminders=coalesce((p_data->>'reminders')::boolean,reminders)
   where id=eid;
   perform private.booking_order(eid,auth.uid());
 end if;
 select * into e from private.agenda_events where id=eid;
 if e.customer_id is not null and e.work_order_id is not null then
   select * into w from private.work_orders where id=e.work_order_id for update;
   if e.cancelled and exists(select from private.clocks where work_order_id=w.id) then raise exception 'open_clock'; end if;
   if not e.cancelled and w.status in ('cancelled','done') then raise exception 'closed_order'; end if;
   if w.status not in ('cancelled','done') and (e.cancelled or w.title<>e.title or w.scope<>e.customer_brief
      or (e.owner_id is not null and e.owner_id<>w.owner_id)) then
     update private.work_orders set title=e.title,scope=e.customer_brief,owner_id=coalesce(e.owner_id,owner_id),
       status=case when e.cancelled then 'cancelled' else status end,updated=now(),revision=revision+1 where id=w.id returning * into w;
     insert into private.order_history(order_id,actor,action,snapshot) values(w.id,auth.uid(),'update',to_jsonb(w));
   end if;
 end if;
 update private.agenda_history set snapshot=snapshot||to_jsonb(e) where event_id=eid and action=p_action and (snapshot->>'revision')::int=e.revision;
 return result;
end $$;
create or replace function public.agenda_action(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.agenda_action(p_action,p_data);
$$;
revoke all on function private.agenda_action(text,jsonb) from public,anon,service_role;
grant execute on function private.agenda_action(text,jsonb) to authenticated;

-- Sync admin edits in either direction without modifying a reservation or attendance response.
alter function private.orders(text,jsonb) rename to orders_before_bookings;
revoke all on function private.orders_before_bookings(text,jsonb) from public,anon,authenticated,service_role;
create function private.orders(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; e private.agenda_events; w private.work_orders;
begin
 result:=private.orders_before_bookings(p_action,p_data);
 if p_action='detail' then
   -- Enrich only the appointments already returned by the existing access filter.
   return jsonb_set(result,'{events}',coalesce((select jsonb_agg(item||jsonb_build_object('customer_work',a.customer_work) order by pos)
     from jsonb_array_elements(result->'events') with ordinality t(item,pos)
     join private.agenda_events a on a.id=(item->>'id')::uuid),'[]'));
 end if;
 if p_action='update' then
   select * into w from private.work_orders where id=(p_data->>'id')::uuid;
   select * into e from private.agenda_events where work_order_id=w.id and customer_id is not null and not cancelled for update;
   if found then
     if w.status='cancelled' then raise exception 'cancel_in_agenda'; end if;
     if length(w.scope)>2000 then raise exception 'brief_length'; end if;
     if w.title<>e.title or w.scope<>e.customer_brief then
       update private.agenda_events set title=w.title,customer_brief=w.scope,revision=revision+1 where id=e.id returning * into e;
       update private.agenda_notices set seen=true where event_id=e.id;
       insert into private.agenda_notices(event_id,user_id,kind,revision) select e.id,g.user_id,'changed',e.revision from private.agenda_guests g where g.event_id=e.id;
       insert into private.agenda_history(actor,event_id,action,snapshot) values(auth.uid(),e.id,'edit',to_jsonb(e));
     end if;
   end if;
 end if;
 return result;
end $$;
create or replace function public.orders(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.orders(p_action,p_data);
$$;
revoke all on function private.orders(text,jsonb) from public,anon,service_role;
grant execute on function private.orders(text,jsonb) to authenticated;

-- Only an active administrator with MFA may list or fetch these financial documents.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('order-pdfs','order-pdfs',false,10485760,array['application/pdf']);
create function private.document_access(path text) returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() or path !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/(invoice|estimate)/[a-zA-Z0-9_-]{1,140}[.]pdf$' then return false; end if;
 return exists(select from private.work_orders where id=split_part(path,'/',1)::uuid);
end $$;
revoke all on function private.document_access(text) from public,anon,service_role;
grant execute on function private.document_access(text) to authenticated;
create policy order_pdf_view on storage.objects for select to authenticated using (bucket_id='order-pdfs' and private.document_access(name));
create policy order_pdf_add on storage.objects for insert to authenticated with check (bucket_id='order-pdfs' and private.document_access(name));

create table private.customer_delivery(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references private.agenda_events,
 days int not null check(days in (1,7)), recipient_hash bytea not null, link_hash bytea not null unique,
 created timestamptz not null default now(), status text not null default 'sending' check(status in ('sending','sent','uncertain')),
 unique(event_id,days)
);
create table private.change_requests(
 id uuid primary key default gen_random_uuid(), delivery_id uuid not null unique references private.customer_delivery,
 message text not null check(length(btrim(message)) between 1 and 1500),
 created timestamptz not null default now(), status text not null default 'pending' check(status in ('pending','accepted','declined')),
 reviewed_by uuid references public.profiles, reviewed_at timestamptz
);
create index request_reviewer on private.change_requests(reviewed_by);
create table private.mail_config(
 singleton boolean primary key default true check(singleton), endpoint text not null,
 nonce_hash bytea, expires timestamptz, last_check timestamptz, ready boolean default false
);
alter table private.mail_config enable row level security;
alter table private.customer_delivery enable row level security;
alter table private.change_requests enable row level security;
revoke all on private.mail_config,private.customer_delivery,private.change_requests from public,anon,authenticated,service_role;

create function private.fingerprint(v text) returns bytea language sql immutable strict set search_path='' as $$
 select sha256(convert_to(v,'UTF8'));
$$;
revoke all on function private.fingerprint(text) from public,anon,authenticated,service_role;

create function private.reminder_due(at_time timestamptz) returns table(eid uuid,days integer)
 language sql stable set search_path='' as $$
 select e.id,d.n from private.agenda_events e
 join private.customers c on c.id=e.customer_id
 join private.work_orders w on w.id=e.work_order_id
 cross join (values(7),(1)) d(n)
 where not e.cancelled and e.reminders and not c.archived and w.status not in ('done','cancelled')
 and e.category='customer' and btrim(c.email) ~ '^[-a-zA-Z0-9_.+]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}$'
 and (e.starts at time zone 'Europe/Amsterdam')::date=(at_time at time zone 'Europe/Amsterdam')::date+d.n
 and extract(hour from at_time at time zone 'Europe/Amsterdam')=10
 and not exists(select from private.customer_delivery m where m.event_id=e.id and m.days=d.n)
 order by e.starts,e.id;
$$;
revoke all on function private.reminder_due(timestamptz) from public,anon,authenticated,service_role;

-- Scheduled job uses a short-lived proof. No service key in cron.job or HTTP request.
create function private.dispatch_customer_mail() returns void language plpgsql set search_path='' as $$
declare url text; proof text;
begin
 select endpoint into url from private.mail_config where singleton;
 if url is null or not exists(select from private.reminder_due(now())) then return; end if;
 proof:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 update private.mail_config set nonce_hash=private.fingerprint(proof),expires=now()+interval '100 seconds';
 perform net.http_post(url:=url,body:=jsonb_build_object('proof',proof),timeout_milliseconds:=100000);
end $$;
revoke all on function private.dispatch_customer_mail() from public,anon,authenticated,service_role;

create function private.mail_worker(act text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare row_mail record; secret text; delivery uuid;
begin
 if not exists(select from private.mail_config where nonce_hash=private.fingerprint(d->>'proof') and expires>now()) then
   raise exception 'access_denied' using errcode='42501'; end if;
 if act='check' then
   update private.mail_config set last_check=now(),ready=(d->>'ready')::boolean;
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
create function public.mail_worker(act text,d jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.mail_worker(act,d);
$$;
revoke all on function public.mail_worker(text,jsonb),private.mail_worker(text,jsonb) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function public.mail_worker(text,jsonb),private.mail_worker(text,jsonb) to service_role;

-- The token is only ever sent in the URL fragment and a POST body. No customer dossier fields.
create function private.customer_link(p_token text,p_message text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r record;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'invalid_link'; end if;
 select m.id,e.title,e.customer_work,e.starts into r from private.customer_delivery m
 join private.agenda_events e on e.id=m.event_id join private.customers c on c.id=e.customer_id
 join private.work_orders w on w.id=e.work_order_id
 where m.link_hash=private.fingerprint(p_token) and e.starts>now() and not e.cancelled and e.reminders and not c.archived
 and w.status not in ('done','cancelled') and m.recipient_hash=private.fingerprint(lower(btrim(c.email)))
 for update of m,e;
 if not found then raise exception 'invalid_link'; end if;
 if p_message is not null then
   if length(btrim(p_message)) not between 1 and 1500 then raise exception 'invalid_message'; end if;
   insert into private.change_requests(delivery_id,message) values(r.id,btrim(p_message)) on conflict do nothing;
 end if;
 return jsonb_build_object('title',r.title,'work',r.customer_work,'starts',r.starts,
  'submitted',exists(select from private.change_requests where delivery_id=r.id));
end $$;
create function public.customer_link(p_token text,p_message text) returns jsonb language sql security invoker set search_path='' as $$
 select private.customer_link(p_token,p_message);
$$;
revoke all on function public.customer_link(text,text),private.customer_link(text,text) from public,anon,authenticated,service_role;
grant usage on schema private to anon;
grant execute on function public.customer_link(text,text),private.customer_link(text,text) to anon,authenticated;

create function private.customer_desk(act text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.agenda_events; r private.change_requests; w private.work_orders;
begin
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if act='pending' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'starts',e.starts,'title',e.title,'customer',c.name) order by e.starts)
   from private.agenda_events e join private.customers c on c.id=e.customer_id
   where not e.cancelled and exists(select from private.change_requests q join private.customer_delivery m on q.delivery_id=m.id
    where m.event_id=e.id and q.status='pending')),'[]');
 end if;
 select * into e from private.agenda_events where id=(d->>'id')::uuid and customer_id is not null for update;
 if not found then raise exception 'invalid_event'; end if;
 if act='detail' then
  return jsonb_build_object('email',(select email from private.customers where id=e.customer_id),
   'deliveries',coalesce((select jsonb_agg(jsonb_build_object('days',days,'status',status,'created',created)) from private.customer_delivery where event_id=e.id),'[]'),
   'requests',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'message',q.message,'created',q.created,'status',q.status) order by q.created desc)
      from private.change_requests q join private.customer_delivery m on m.id=q.delivery_id where m.event_id=e.id),'[]'));
 end if;
 if act not in ('accept','decline') or act is null or e.cancelled or e.revision is distinct from (d->>'revision')::int then raise exception 'stale_event'; end if;
 select q.* into r from private.change_requests q join private.customer_delivery m on m.id=q.delivery_id
  where q.id=(d->>'request')::uuid and m.event_id=e.id and q.status='pending' for update of q;
 if not found then raise exception 'stale_request'; end if;
 if act='accept' then
   if e.starts<=now() or coalesce(length(btrim(d->>'title')),0) not between 1 and 120 then raise exception 'invalid_event'; end if;
   update private.work_orders set title=btrim(d->>'title'),updated=now(),revision=revision+1 where id=e.work_order_id and status not in ('done','cancelled') returning * into w;
   if not found then raise exception 'closed_order'; end if;
   update private.agenda_events set title=w.title,customer_work=btrim(d->>'work'),revision=revision+1 where id=e.id returning * into e;
   update private.agenda_notices set seen=true where event_id=e.id;
   insert into private.agenda_notices(event_id,user_id,kind,revision) select e.id,g.user_id,'changed',e.revision from private.agenda_guests g where g.event_id=e.id;
   insert into private.order_history(order_id,actor,action,snapshot) values(w.id,auth.uid(),'update',to_jsonb(w));
 end if;
 update private.change_requests set status=case when act='accept' then 'accepted' else 'declined' end,reviewed_by=auth.uid(),reviewed_at=now() where id=r.id;
 insert into private.agenda_history(actor,event_id,action,snapshot) values(auth.uid(),e.id,act,to_jsonb(e)||jsonb_build_object('request',r.id));
 return 'true';
end $$;
create function public.customer_desk(act text,d jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.customer_desk(act,d);
$$;
revoke all on function public.customer_desk(text,jsonb),private.customer_desk(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.customer_desk(text,jsonb),private.customer_desk(text,jsonb) to authenticated;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- Check every five minutes during both possible UTC hours. Dutch local time determines eligibility.
select cron.schedule('customer-appointments','*/5 8,9 * * *','select private.dispatch_customer_mail()');
