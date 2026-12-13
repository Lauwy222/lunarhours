-- Work orders are private. Hours, calendar events and stock movements stay authoritative.
create sequence private.order_serial;
create function private.order_number() returns text language sql volatile set search_path='' as $$
 select 'LC-'||to_char(now() at time zone 'Europe/Amsterdam','YYYY')||'-'||lpad(n,greatest(3,length(n)),'0')
 from (select nextval('private.order_serial')::text n) s;
$$;
revoke all on function private.order_number() from public,anon,authenticated;
create table private.work_orders(
 id uuid primary key default gen_random_uuid(),
 number text not null unique default private.order_number(),
 title text not null check(length(btrim(title)) between 1 and 120),
 scope text not null default '' check(length(scope)<=4000),
 customer_id uuid references private.customers, vehicle_id uuid,
 check ((customer_id is null)=(vehicle_id is null)),
 foreign key(customer_id,vehicle_id) references private.vehicles(customer_id,id),
 owner_id uuid not null references public.profiles,
 due date check(due between date '2000-01-01' and date '2200-01-01'),
 status text not null check(status in ('draft','planned','working','waiting','done','cancelled')),
 planned_minutes integer not null check(planned_minutes between 0 and 600000),
 sale_cents bigint check(sale_cents between 0 and 999999999),
 material_cents bigint check(material_cents between 0 and 999999999),
 tasks jsonb not null default '[]' check(jsonb_array_length(tasks)<=100),
 revision integer not null default 1,
 created timestamptz not null default now(), updated timestamptz not null default now()
);
create index orders_car on private.work_orders(customer_id,vehicle_id);
create index orders_owner on private.work_orders(owner_id);
create table private.order_history(
 id bigint generated always as identity primary key,
 order_id uuid references private.work_orders not null,
 actor uuid not null references public.profiles, action text not null,
 created timestamptz not null default now(), snapshot jsonb not null
);
create index orders_timeline on private.order_history(order_id,id);
alter table private.work_orders enable row level security;
alter table private.order_history enable row level security;
revoke all on private.work_orders,private.order_history from public,anon,authenticated,service_role;
revoke all on sequence private.order_serial from public,anon,authenticated,service_role;

alter table private.agenda_events add column work_order_id uuid references private.work_orders;
create index orders_events on private.agenda_events(work_order_id);
alter table public.time_entries add column work_order_id uuid references private.work_orders;
create index orders_entries on public.time_entries(work_order_id);
grant insert(work_order_id),update(work_order_id) on public.time_entries to authenticated;

create function private.order_access(oid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_user() and exists(select from private.work_orders w where w.id=oid and
 (private.is_admin() or w.owner_id=auth.uid() or exists(
   select from private.agenda_events e join private.agenda_guests g on g.event_id=e.id
   where e.work_order_id=w.id and not e.cancelled and g.user_id=auth.uid())));
$$;

-- An entry may only reference an accessible order of its own work category.
create function private.check_order_entry() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.work_order_id is not null then
   if not private.order_access(new.work_order_id) or not exists(
     select from private.work_orders w where w.id=new.work_order_id
      and new.category=case when w.customer_id is null then 'internal' else 'customer' end
      and (w.status not in ('done','cancelled') or (tg_op='UPDATE' and old.work_order_id=w.id))
      for share) then raise exception 'invalid_order' using errcode='42501'; end if;
 end if;
 return new;
end $$;
create trigger check_order_entry before insert or update on public.time_entries for each row execute function private.check_order_entry();

-- Serialize order closure with material reservations and usage.
create function private.check_order_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare state text;
begin
 select w.status into state from private.work_orders w join private.agenda_events e on e.work_order_id=w.id
 where e.id=new.event_id for share of w;
 if state in ('done','cancelled') then raise exception 'closed_order'; end if;
 return new;
end $$;
create trigger check_order_hold before insert or update on private.event_holds for each row execute function private.check_order_stock();
create trigger check_order_use before insert on private.event_use for each row execute function private.check_order_stock();

create function private.attach_order(oid uuid,eid uuid) returns void language plpgsql security definer set search_path='' as $$
declare w private.work_orders;
begin
 select * into w from private.work_orders where id=oid and status not in ('done','cancelled') for update;
 if not found or not private.is_admin() then raise exception 'invalid_order'; end if;
 update private.agenda_events set work_order_id=oid where id=eid and not cancelled and work_order_id is null
   and customer_id is not distinct from w.customer_id and vehicle_id is not distinct from w.vehicle_id
   and category=case when w.customer_id is null then 'internal' else 'customer' end;
 if not found then raise exception 'order_mismatch'; end if;
 insert into private.order_history(order_id,actor,action,snapshot) values(oid,auth.uid(),'link',jsonb_build_object('event_id',eid));
end $$;

alter function private.agenda_action(text,jsonb) rename to agenda_before_orders;
revoke all on function private.agenda_before_orders(text,jsonb) from public,anon,authenticated;
create function private.agenda_action(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; eid uuid:=(p_data->>'id')::uuid;
begin
 result:=private.agenda_before_orders(p_action,p_data);
 if p_action='create' and p_data->>'work_order_id' is not null then
   perform private.attach_order((p_data->>'work_order_id')::uuid,eid);
 elsif p_action='edit' and exists(
   select from private.agenda_events e join private.work_orders w on w.id=e.work_order_id where e.id=eid and
    (e.customer_id is distinct from w.customer_id or e.vehicle_id is distinct from w.vehicle_id or
    e.category<>case when w.customer_id is null then 'internal' else 'customer' end))
 then raise exception 'order_mismatch'; end if;
 return result;
end $$;
create or replace function public.agenda_action(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.agenda_action(p_action,p_data);
$$;

create function private.orders(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare oid uuid:=(p_data->>'id')::uuid; adm boolean:=private.is_admin(); w private.work_orders;
 cid uuid:=(p_data->>'customer_id')::uuid; vid uuid:=(p_data->>'vehicle_id')::uuid;
 owner uuid:=(p_data->>'owner_id')::uuid; idx int; label text; payload jsonb;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'number',o.number,'title',o.title,'status',o.status,
    'customer_id',o.customer_id,'vehicle_id',o.vehicle_id,'customer',c.name,'car',nullif(concat_ws(' ',v.make,v.model,v.plate),''),
    'owner',p.display_name,'due',o.due,'planned_minutes',o.planned_minutes,
    'actual',coalesce((select sum(extract(epoch from (ended_at-started_at))/60)::int from public.time_entries where work_order_id=o.id),0))
    order by o.updated desc,o.id) from private.work_orders o left join private.customers c on c.id=o.customer_id
    left join private.vehicles v on v.id=o.vehicle_id join public.profiles p on p.id=o.owner_id
    where (adm or private.order_access(o.id)) and (cid is null or o.customer_id=cid)), '[]');
 elsif p_action='detail' then
  if not private.order_access(oid) then raise exception 'access_denied' using errcode='42501'; end if;
  select * into w from private.work_orders where id=oid;
  payload:=to_jsonb(w)-'sale_cents'-'material_cents';
  if adm then
   payload:=payload||jsonb_build_object('sale_cents',w.sale_cents,'material_cents',w.material_cents,
    'history',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'actor',p.display_name,'created',h.created,'action',h.action,
      'status',h.snapshot->>'status') order by h.id desc) from private.order_history h join public.profiles p on h.actor=p.id where h.order_id=oid),'[]'),
    'available',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'starts',e.starts) order by e.starts desc)
     from private.agenda_events e where e.work_order_id is null and not e.cancelled
      and e.customer_id is not distinct from w.customer_id and e.vehicle_id is not distinct from w.vehicle_id
      and e.category=case when w.customer_id is null then 'internal' else 'customer' end),'[]'));
  end if;
  return payload||jsonb_build_object('customer',(select name from private.customers where id=w.customer_id),
   'car',(select concat_ws(' ',make,model,plate) from private.vehicles where id=w.vehicle_id),
   'owner',(select display_name from public.profiles where id=w.owner_id),
   'actual',coalesce((select sum(extract(epoch from (ended_at-started_at))/60)::int from public.time_entries where work_order_id=oid),0),
   'hours',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',p.display_name,'started',t.started_at,
      'minutes',extract(epoch from (t.ended_at-t.started_at))/60) order by t.started_at desc)
      from public.time_entries t join public.profiles p on p.id=t.user_id where t.work_order_id=oid and (adm or t.user_id=auth.uid())),'[]'),
   'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'starts',e.starts,'title',e.title,'cancelled',e.cancelled,
      'team',coalesce((select jsonb_agg(p.display_name order by p.display_name) from private.agenda_guests g join public.profiles p on p.id=g.user_id where g.event_id=e.id),'[]'),
      'held',coalesce((select jsonb_agg(jsonb_build_object('name',p.name,'qty',h.quantity,'unit',p.unit)) from private.event_holds h
       join public.stock_products p on p.id=h.product_id where h.event_id=e.id),'[]'),
      'used',coalesce((select jsonb_agg(jsonb_build_object('name',m.product_name_snapshot,'qty',-m.delta,'unit',p.unit))
       from private.event_use u join public.stock_movements m on m.id=u.movement_id join public.stock_products p on p.id=m.product_id
       where u.event_id=e.id and not exists(select from public.stock_movements r where r.reverses_id=m.id)),'[]'))
     order by e.starts) from private.agenda_events e where e.work_order_id=oid and (adm or (not e.cancelled and private.event_access(e.id)))),'[]'));
 end if;

 if not adm and (p_action is distinct from 'toggle' or not private.order_access(oid)) then
   raise exception 'access_denied' using errcode='42501';
 end if;
 if p_action='create' then
  if cid is not null and not exists(select from private.customers c join private.vehicles v on v.customer_id=c.id
    where c.id=cid and v.id=vid and not c.archived and not v.archived for share) then raise exception 'invalid_vehicle'; end if;
  if not exists(select from public.profiles where id=owner and is_active) then raise exception 'invalid_owner'; end if;
  insert into private.work_orders(title,scope,owner_id,customer_id,vehicle_id,status,planned_minutes,due,sale_cents,material_cents)
   values(btrim(p_data->>'title'),btrim(p_data->>'scope'),owner,cid,vid,p_data->>'status',(p_data->>'planned_minutes')::int,
    (p_data->>'due')::date,(p_data->>'sale_cents')::bigint,(p_data->>'material_cents')::bigint) returning * into w;
  oid:=w.id;
 else
  select * into w from private.work_orders where id=oid for update;
  if not found or w.revision is distinct from (p_data->>'revision')::int then raise exception 'stale_order'; end if;
  if p_action='update' then
   if owner is distinct from w.owner_id and not exists(select from public.profiles where id=owner and is_active) then raise exception 'invalid_owner'; end if;
   if p_data->>'status' in ('done','cancelled') and exists(select from private.event_holds h join private.agenda_events e on e.id=h.event_id where e.work_order_id=oid)
    then raise exception 'outstanding_holds'; end if;
   w.title:=btrim(p_data->>'title'); w.scope:=btrim(p_data->>'scope'); w.owner_id:=owner;
   w.status:=p_data->>'status'; w.due:=(p_data->>'due')::date; w.planned_minutes:=(p_data->>'planned_minutes')::int;
   w.sale_cents:=(p_data->>'sale_cents')::bigint; w.material_cents:=(p_data->>'material_cents')::bigint;
  elsif w.status in ('done','cancelled') then raise exception 'closed_order';
  elsif p_action='link' then
   perform private.attach_order(oid,(p_data->>'event_id')::uuid);
   return to_jsonb(oid);
  elsif p_action='task' then
   label:=btrim(p_data->>'label');
   if label is null or length(label) not between 1 and 200 then raise exception 'invalid_task'; end if;
   w.tasks:=w.tasks||jsonb_build_array(jsonb_build_object('label',label,'done',false));
  elsif p_action in ('toggle','remove') then
   idx:=(p_data->>'index')::int;
   if idx is null or idx<0 or idx>=jsonb_array_length(w.tasks) then raise exception 'invalid_task'; end if;
   if p_action='remove' then w.tasks:=w.tasks-idx;
   else w.tasks:=jsonb_set(w.tasks,array[idx::text,'done'],to_jsonb(not (w.tasks->idx->>'done')::boolean)); end if;
  else raise exception 'invalid_action'; end if;
  update private.work_orders set title=w.title,scope=w.scope,owner_id=w.owner_id,status=w.status,due=w.due,
    planned_minutes=w.planned_minutes,sale_cents=w.sale_cents,material_cents=w.material_cents,tasks=w.tasks,
    updated=now(),revision=revision+1 where id=oid returning * into w;
 end if;
 insert into private.order_history(order_id,actor,action,snapshot) values(oid,auth.uid(),p_action,to_jsonb(w));
 if p_action='create' and p_data->>'event_id' is not null then perform private.attach_order(oid,(p_data->>'event_id')::uuid); end if;
 return to_jsonb(oid);
end $$;
create function public.orders(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.orders(p_action,p_data);
$$;
revoke all on function private.orders(text,jsonb),public.orders(text,jsonb),private.order_access(uuid),
 private.check_order_entry(),private.check_order_stock(),private.attach_order(uuid,uuid),private.agenda_action(text,jsonb)
 from public,anon,authenticated;
grant execute on function private.orders(text,jsonb),public.orders(text,jsonb),private.agenda_action(text,jsonb) to authenticated;

-- Private JPEG uploads, with authenticated downloads rather than public links.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('order-photos','order-photos',false,5242880,array['image/jpeg']);
create function private.order_photo_access(path text,writing boolean) returns boolean language plpgsql stable security definer set search_path='' as $$
declare oid uuid;
begin
 if path !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/(before|after)-[a-f0-9-]{36}[.]jpg$' then return false; end if;
 oid:=split_part(path,'/',1)::uuid;
 return private.order_access(oid) and (not writing or exists(select from private.work_orders where id=oid and status not in ('done','cancelled')));
end $$;
revoke all on function private.order_photo_access(text,boolean) from public,anon,authenticated;
grant execute on function private.order_photo_access(text,boolean) to authenticated;
create policy order_photo_read on storage.objects for select to authenticated using
 (bucket_id='order-photos' and private.order_photo_access(name,false));
create policy order_photo_upload on storage.objects for insert to authenticated with check
 (bucket_id='order-photos' and private.order_photo_access(name,true));
create policy order_photo_delete on storage.objects for delete to authenticated using
 (bucket_id='order-photos' and private.is_admin() and private.order_photo_access(name,false));
