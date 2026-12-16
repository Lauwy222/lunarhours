-- The order remains the single source of truth. Only enrich events the caller already sees.
create function private.visit_state(doc jsonb) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_set(doc,'{events}',coalesce((select jsonb_agg(item ||
   jsonb_build_object('completed',coalesce(w.status='done',false)) ||
   case when private.is_admin() and w.id is not null then
     jsonb_build_object('order_revision',w.revision,'unfinished_tasks',
       (select count(*) from jsonb_array_elements(w.tasks) t where t->>'done'='false'))
   else '{}'::jsonb end order by pos)
 from jsonb_array_elements(doc->'events') with ordinality x(item,pos)
 join private.agenda_events e on e.id=(item->>'id')::uuid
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
      or (w.status='done')<>(p_action='reopen') then raise exception 'stale_event'; end if;
   -- Reuse checks on active clocks and stock reservations. Ignore client-supplied amounts and status.
   perform private.orders('update',to_jsonb(w)||jsonb_build_object('status',
     case when p_action='finish' then 'done' else 'working' end));
   return 'true'::jsonb;
 end if;
 if p_action in ('cancel','respond','edit') and exists(
   select from private.agenda_events a join private.work_orders o on o.id=a.work_order_id
   where a.id=eid and a.customer_id is not null and o.status='done' and private.event_access(a.id))
   then raise exception 'closed_order'; end if;
 return private.agenda_before_visit_finish(p_action,p_data);
end $$;

create function private.team_availability(p_actor uuid,p_event uuid,p_revision int,p_pending boolean,p_confirm text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.agenda_events a join private.work_orders o on o.id=a.work_order_id
    where a.id=p_event and a.customer_id is not null and o.status='done')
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
