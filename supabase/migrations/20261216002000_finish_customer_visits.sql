-- One primary customer appointment per work order, plus individual team shifts.
alter table private.agenda_events
 add column visit_parent uuid references private.agenda_events,
 add column day_task text not null default '' check(length(day_task)<=120),
 add column day_finished boolean not null default false,
 add constraint child_shift_no_mail check(visit_parent is null or
  (visit_parent<>id and not reminders and category='customer' and customer_id is not null and work_order_id is not null));
drop index private.customer_order_once;
create unique index customer_order_once on private.agenda_events(work_order_id)
 where category='customer' and work_order_id is not null and not cancelled and visit_parent is null;
create index visit_days on private.agenda_events(visit_parent,starts) where visit_parent is not null;
create function private.visit_end(root uuid) returns timestamptz language sql stable set search_path='' as $$
 select max(ends) from private.agenda_events where (id=root or visit_parent=root) and not cancelled;
$$;
revoke all on function private.visit_end(uuid) from public,anon,authenticated,service_role;

-- The order remains the single source of truth. Only enrich events the caller already sees.
create function private.visit_state(doc jsonb) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_set(doc,'{events}',coalesce((select jsonb_agg(item ||
   jsonb_build_object('completed',e.day_finished or coalesce(w.status='done',false),
     'visit_closed',coalesce(w.status='done',false),'visit_parent',e.visit_parent,
     'visit_start',root.starts,'visit_end',private.visit_end(root.id),
     'day_count',(select count(*) from private.agenda_events a where (a.id=root.id or a.visit_parent=root.id) and not a.cancelled),
     'day_number',(select count(*) from private.agenda_events a where (a.id=root.id or a.visit_parent=root.id) and not a.cancelled and a.starts<=e.starts)) ||
   case when private.is_admin() and w.id is not null then
     jsonb_build_object('order_revision',w.revision,'unfinished_tasks',
       (select count(*) from jsonb_array_elements(w.tasks) t where t->>'done'='false'))
   else '{}'::jsonb end order by pos)
 from jsonb_array_elements(doc->'events') with ordinality x(item,pos)
 join private.agenda_events e on e.id=(item->>'id')::uuid
 join private.agenda_events root on root.id=coalesce(e.visit_parent,e.id)
 left join private.work_orders w on w.id=e.work_order_id and e.customer_id is not null and not e.cancelled),'[]'));
$$;
revoke all on function private.visit_state(jsonb) from public,anon,authenticated,service_role;

alter function private.agenda_read(timestamptz,timestamptz) rename to agenda_before_visit_state;
alter function private.crm(text,jsonb) rename to crm_before_visit_state;
alter function private.agenda_action(text,jsonb) rename to agenda_before_visit_finish;
alter function private.team_availability(uuid,uuid,int,boolean,text) rename to team_before_visit_finish;
revoke all on function private.agenda_before_visit_state(timestamptz,timestamptz),
 private.crm_before_visit_state(text,jsonb),private.agenda_before_visit_finish(text,jsonb),
 private.team_before_visit_finish(uuid,uuid,int,boolean,text) from public,anon,authenticated,service_role;

create function private.agenda_read(p_from timestamptz,p_until timestamptz) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.visit_state(private.agenda_before_visit_state(p_from,p_until));
$$;
create function private.crm(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result:=private.crm_before_visit_state(p_action,p_data);
 if p_action='detail' then return private.visit_state(result); end if;
 return result;
end $$;

-- Closing or reopening in the order editor also invalidates stale agenda forms.
create function private.visit_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare e private.agenda_events;
begin
 for e in select * from private.agenda_events where work_order_id=new.id
   and customer_id is not null and not cancelled for update
 loop
   if new.status='done' then
     if e.starts>now() then raise exception 'visit_not_started'; end if;
     if exists(select from private.change_requests q join private.customer_delivery d on d.id=q.delivery_id
       where d.event_id=e.id and q.status='pending') then raise exception 'pending_changes'; end if;
     update private.agenda_notices set seen=true where event_id=e.id and not seen;
   end if;
   update private.agenda_events set revision=revision+1 where id=e.id;
   insert into private.agenda_history(event_id,actor,action,snapshot)
     values(e.id,auth.uid(),case when new.status='done' then 'finish' else 'reopen' end,
       jsonb_build_object('revision',e.revision+1,'order_id',new.id,'status',new.status));
 end loop;
 return new;
end $$;
revoke all on function private.visit_changed() from public,anon,authenticated,service_role;
create trigger visit_changed after update of status on private.work_orders
 for each row when ((old.status='done') is distinct from (new.status='done'))
 execute function private.visit_changed();

create function private.agenda_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare eid uuid:=(p_data->>'id')::uuid; e private.agenda_events; w private.work_orders;
 result jsonb; part jsonb; child private.agenda_events; last_end timestamptz; t1 timestamptz; t2 timestamptz;
 new_id uuid; minutes int:=0;
begin
 if p_action in ('finish','reopen') then
   if private.is_admin() is not true then raise exception 'access_denied' using errcode='42501'; end if;
   select o.* into w from private.work_orders o join private.agenda_events a on a.work_order_id=o.id
    where a.id=eid and a.customer_id is not null for update of o;
   if not found or w.id is distinct from (p_data->>'work_order_id')::uuid
      or w.revision is distinct from (p_data->>'order_revision')::int then raise exception 'stale_event'; end if;
   select * into e from private.agenda_events where id=eid for update;
   if not found or e.work_order_id is distinct from w.id or e.customer_id is null or e.cancelled
      or e.revision is distinct from (p_data->>'revision')::int or w.status='cancelled'
      or (w.status='done' or e.day_finished)<>(p_action='reopen') then raise exception 'stale_event'; end if;
   if w.status<>'done' and (e.day_finished or e.ends<private.visit_end(coalesce(e.visit_parent,e.id))) then
     if e.starts>now() then raise exception 'visit_not_started'; end if;
     if exists(select from private.event_holds where event_id=e.id) then raise exception 'outstanding_holds'; end if;
     if exists(select from private.clocks where work_order_id=w.id) then raise exception 'open_clock'; end if;
     update private.agenda_events set day_finished=(p_action='finish'),revision=revision+1 where id=e.id;
     update private.agenda_notices set seen=true where event_id=e.id;
     insert into private.agenda_history(event_id,actor,action,snapshot)
       values(e.id,auth.uid(),p_action||'_day',jsonb_build_object('revision',e.revision+1));
     return 'true'::jsonb;
   end if;
   -- Reuse checks on active clocks and stock reservations. Ignore client-supplied amounts and status.
   perform private.orders('update',to_jsonb(w)||jsonb_build_object('status',
     case when p_action='finish' then 'done' else 'working' end));
   return 'true'::jsonb;
 end if;
 if p_action in ('cancel','respond','edit') and exists(
   select from private.agenda_events a join private.work_orders o on o.id=a.work_order_id
   where a.id=eid and a.customer_id is not null and (o.status='done' or a.day_finished) and private.event_access(a.id))
   then raise exception 'closed_order'; end if;
 if p_action not in ('create','edit','cancel') or p_action is null then
   return private.agenda_before_visit_finish(p_action,p_data);
 end if;
 if private.is_admin() is not true then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action<>'create' then
   select * into e from private.agenda_events where id=eid for update;
   if not found or e.cancelled or e.revision is distinct from (p_data->>'revision')::int then raise exception 'stale_event'; end if;
   if e.visit_parent is not null then
     if p_action='edit' then
       if e.starts is distinct from (p_data->>'starts')::timestamptz or e.ends is distinct from (p_data->>'ends')::timestamptz
         then raise exception 'fixed_booking'; end if;
       return private.agenda_before_reminders('edit',p_data||jsonb_build_object('category','customer',
         'customer_id',e.customer_id,'vehicle_id',e.vehicle_id,'customer_brief',e.customer_brief));
     end if;
     result:=private.agenda_before_reminders('cancel',p_data);
     update private.agenda_events set revision=revision+1 where id=e.visit_parent;
     minutes:=-round(extract(epoch from(e.ends-e.starts))/60)::int;
     eid:=e.visit_parent;
   elsif p_action='cancel' then
     for child in select * from private.agenda_events where visit_parent=eid and not cancelled for update loop
       perform private.agenda_before_reminders('cancel',jsonb_build_object('id',child.id,'revision',child.revision));
     end loop;
     return private.agenda_before_visit_finish('cancel',p_data);
   end if;
 end if;
 if minutes=0 then
   result:=private.agenda_before_visit_finish(p_action,p_data);
   if p_data?'day_task' then
     update private.agenda_events set day_task=btrim(coalesce(p_data->>'day_task','')) where id=eid and customer_id is not null;
   end if;
 end if;
 select * into e from private.agenda_events where id=eid for update;
 if p_action<>'cancel' and jsonb_array_length(p_data->'extra_days')>0 then
   if e.work_order_id is null or e.customer_id is null or e.visit_parent is not null or e.cancelled then raise exception 'invalid_order'; end if;
   last_end:=private.visit_end(e.id);
   for part in select value from jsonb_array_elements(p_data->'extra_days') loop
     t1:=(part->>'starts')::timestamptz; t2:=(part->>'ends')::timestamptz;
     if t1 is null or t2 is null or t1>=t2 or t1<last_end or t2>t1+interval '25 hours'
       or (t1 at time zone 'Europe/Amsterdam')::date<=(last_end at time zone 'Europe/Amsterdam')::date
       then raise exception 'invalid_day'; end if;
     new_id:=gen_random_uuid();
     perform private.agenda_before_orders('create',jsonb_build_object('id',new_id,'category','customer',
       'customer_id',e.customer_id,'vehicle_id',e.vehicle_id,'customer_brief',e.customer_brief,
       'title',btrim(part->>'title'),'location',e.location,'notes','','guests',part->'guests',
       'starts',t1,'ends',t2));
     update private.agenda_events set visit_parent=e.id,work_order_id=e.work_order_id,reminders=false where id=new_id;
     minutes:=minutes+round(extract(epoch from(t2-t1))/60)::int;
     last_end:=t2;
   end loop;
 end if;
 if minutes<>0 then
   update private.work_orders set planned_minutes=greatest(0,planned_minutes+minutes),
     due=(private.visit_end(e.id) at time zone 'Europe/Amsterdam')::date,updated=now(),revision=revision+1
     where id=e.work_order_id and status not in ('done','cancelled') returning * into w;
   if not found then raise exception 'closed_order'; end if;
   insert into private.order_history(order_id,actor,action,snapshot) values(w.id,auth.uid(),'update',to_jsonb(w));
 end if;
 return result;
end $$;

create function private.team_availability(p_actor uuid,p_event uuid,p_revision int,p_pending boolean,p_confirm text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.agenda_events a join private.work_orders o on o.id=a.work_order_id
    where a.id=p_event and a.customer_id is not null and (o.status='done' or a.day_finished))
   then raise exception 'stale_event'; end if;
 return private.team_before_visit_finish(p_actor,p_event,p_revision,p_pending,p_confirm);
end $$;
revoke all on function private.agenda_read(timestamptz,timestamptz),private.crm(text,jsonb),
 private.agenda_action(text,jsonb),private.team_availability(uuid,uuid,int,boolean,text)
 from public,anon,authenticated,service_role;
grant execute on function private.agenda_read(timestamptz,timestamptz),private.crm(text,jsonb),
 private.agenda_action(text,jsonb) to authenticated;
grant execute on function private.team_availability(uuid,uuid,int,boolean,text) to service_role;

-- Rebind the existing public entry points after moving their guarded implementations.
create or replace function public.agenda_read(p_from timestamptz,p_until timestamptz) returns jsonb
language sql stable security invoker set search_path='' as $$
 select private.agenda_read(p_from,p_until);
$$;
create or replace function public.agenda_action(p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select private.agenda_action(p_action,p_data);
$$;
create or replace function public.crm(p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select private.crm(p_action,p_data);
$$;
create or replace function public.team_availability(p_actor uuid,p_event uuid,p_revision int,p_pending boolean,p_confirm text)
returns jsonb language sql security invoker set search_path='' as $$
 select private.team_availability(p_actor,p_event,p_revision,p_pending,p_confirm);
$$;

create or replace function private.orders(text,jsonb) rename to orders_before_bookings;
revoke all on function private.orders_before_bookings(text,jsonb) from public,anon,authenticated,service_role;
create function private.orders(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; e private.agenda_events; w private.work_orders;
begin
 result:=private.orders_before_bookings(p_action,p_data);
 if p_action='detail' then
   -- Enrich only the appointments already returned by the existing access filter.
   return jsonb_set(result,'{events}',coalesce((select jsonb_agg(item||jsonb_build_object('customer_work',a.customer_work,'day_task',a.day_task,'visit_parent',a.visit_parent,'ends',a.ends,'day_finished',a.day_finished) order by pos)
     from jsonb_array_elements(result->'events') with ordinality t(item,pos)
     join private.agenda_events a on a.id=(item->>'id')::uuid),'[]'));
 end if;
 if p_action='update' then
   select * into w from private.work_orders where id=(p_data->>'id')::uuid;
   select * into e from private.agenda_events where work_order_id=w.id and customer_id is not null and visit_parent is null and not cancelled for update;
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

create or replace function private.check_order_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare state text;
begin
 select w.status into state from private.work_orders w join private.agenda_events e on e.work_order_id=w.id
 where e.id=new.event_id for share of w;
 if exists(select from private.agenda_events where id=new.event_id and day_finished) then raise exception 'closed_order'; end if;
 if state in ('done','cancelled') then raise exception 'closed_order'; end if;
 return new;
end $$;


-- days=0 denotes a manual appointment mail. Automatic reminders retain their unique key.
alter table private.customer_delivery drop constraint customer_delivery_days_check,
 drop constraint customer_delivery_event_id_days_key,
 add constraint customer_delivery_days_check check(days in (0,1,7)),
 add column requested_by uuid references public.profiles;
create unique index automatic_booking_once on private.customer_delivery(event_id,days) where days<>0;
create function private.manual_booking_mail(p_actor uuid,p_event uuid,p_request uuid,p_email text,p_revision int,p_result text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; secret text;
begin
 if not exists(select from public.profiles where id=p_actor and role='admin' and is_active)
   then raise exception 'access_denied' using errcode='42501'; end if;
 if p_result is not null then
   update private.customer_delivery set status=case when p_result='sent' then 'sent' else 'uncertain' end
     where id=p_request and requested_by=p_actor and event_id=p_event and days=0 and status='sending';
   return to_jsonb(found);
 end if;
 select e.title,e.customer_work,e.starts,btrim(c.email) as email into r
 from private.agenda_events e join private.customers c on c.id=e.customer_id
 join private.work_orders w on w.id=e.work_order_id
 where e.id=p_event and e.revision=p_revision and e.starts>now() and e.visit_parent is null and not e.cancelled
   and e.reminders and not c.archived and w.status not in ('done','cancelled')
   and btrim(c.email)=btrim(p_email) and btrim(c.email) ~ '^[-a-zA-Z0-9_.+]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}$'
 for update of e,c;
 if not found then raise exception 'invalid_event'; end if;
 if exists(select from private.customer_delivery where event_id=p_event and created>now()-interval '1 minute') then
   raise exception 'recent_mail'; end if;
 secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into private.customer_delivery(id,event_id,days,recipient_hash,link_hash,requested_by)
 values(p_request,p_event,0,private.fingerprint(lower(r.email)),private.fingerprint(secret),p_actor);
 return jsonb_build_object('id',p_request,'title',r.title,'work',r.customer_work,'starts',r.starts,
   'ends',private.visit_end(p_event),'days',0,'email',r.email,'token',secret);
end $$;
create function public.manual_booking_mail(p_actor uuid,p_event uuid,p_request uuid,p_email text,p_revision int,p_result text)
returns jsonb language sql security invoker set search_path='' as $$
 select private.manual_booking_mail(p_actor,p_event,p_request,p_email,p_revision,p_result);
$$;
revoke all on function private.manual_booking_mail(uuid,uuid,uuid,text,int,text),
 public.manual_booking_mail(uuid,uuid,uuid,text,int,text) from public,anon,authenticated,service_role;
grant execute on function private.manual_booking_mail(uuid,uuid,uuid,text,int,text),
 public.manual_booking_mail(uuid,uuid,uuid,text,int,text) to service_role;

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
   select e.id,e.title,e.customer_work,e.starts,private.visit_end(e.id) as ends,c.email,s.days into row_mail
    from private.reminder_due(now()) s join private.agenda_events e on e.id=s.eid join private.customers c on c.id=e.customer_id
    where not e.cancelled and e.reminders and not c.archived order by e.starts limit 1 for update of e,c skip locked;
   if not found then return 'null'; end if;
   secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into private.customer_delivery(event_id,days,recipient_hash,link_hash)
    values(row_mail.id,row_mail.days,private.fingerprint(lower(btrim(row_mail.email))),private.fingerprint(secret))
    on conflict do nothing returning id into delivery;
   if not found then return 'null'; end if;
   return jsonb_build_object('id',delivery,'title',row_mail.title,'work',row_mail.customer_work,
    'starts',row_mail.starts,'ends',row_mail.ends,'days',row_mail.days,'email',btrim(row_mail.email),'token',secret);
 end if;
 raise exception 'invalid_action';
end $$;

create or replace function private.customer_link(p_token text,p_message text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r record;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'invalid_link'; end if;
 select m.id,e.title,e.customer_work,e.starts,private.visit_end(e.id) as ends into r from private.customer_delivery m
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
  'submitted',exists(select from private.change_requests where delivery_id=r.id)) ||
    case when (r.ends at time zone 'Europe/Amsterdam')::date>(r.starts at time zone 'Europe/Amsterdam')::date
         then jsonb_build_object('ends',r.ends) else '{}'::jsonb end;
end $$;
