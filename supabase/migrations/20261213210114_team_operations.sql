-- All operational data is private. Access through the checked dispatcher only.
create table private.clocks(
 user_id uuid primary key references public.profiles,
 revision uuid not null default gen_random_uuid(),
 started timestamptz not null, running timestamptz, spans jsonb not null default '[]',
 description text not null check(length(btrim(description)) between 1 and 500),
 category text not null check(category in ('private','internal','customer')),
 work_order_id uuid references private.work_orders
);
create index clocks_order on private.clocks(work_order_id);
create table private.operation_log(
 id bigint generated always as identity primary key,
 actor uuid not null references public.profiles, created timestamptz not null default now(),
 action text not null, snapshot jsonb not null
);
create index operation_actor on private.operation_log(actor);
alter table private.clocks enable row level security;
alter table private.operation_log enable row level security;
revoke all on private.clocks,private.operation_log from public,anon,authenticated,service_role;

create function private.clock_action(act text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 uid uuid:=auth.uid(); c private.clocks; stamp timestamptz:=date_trunc('minute',now());
 oid uuid:=(d->>'order')::uuid; part jsonb; s timestamptz; e timestamptz; boundary timestamptz;
begin
 if act='clock' then
   return jsonb_build_object('now',now(),'clock',(select to_jsonb(t) from private.clocks t where user_id=uid));
 end if;
 if act='start' then
   if oid is not null and (not private.order_access(oid) or not exists(
      select from private.work_orders where id=oid and status not in ('done','cancelled')
       and d->>'category'=case when customer_id is null then 'internal' else 'customer' end for share))
     then raise exception 'invalid_order'; end if;
   insert into private.clocks(user_id,started,running,description,category,work_order_id)
    values(uid,stamp,stamp,btrim(d->>'description'),d->>'category',oid)
    on conflict do nothing returning * into c;
   if not found then raise exception 'stale_clock'; end if;
 else
   select * into c from private.clocks where user_id=uid for update;
   if not found or c.revision is distinct from (d->>'revision')::uuid then raise exception 'stale_clock'; end if;
   if act='resume' and c.running is null then c.running:=stamp;
   elsif act in ('pause','stop') and (c.running is not null or act='stop') then
     if c.running<stamp then c.spans:=c.spans||jsonb_build_array(jsonb_build_array(c.running,stamp)); end if;
     c.running:=null;
   elsif act is distinct from 'discard' then raise exception 'stale_clock'; end if;

   if act='stop' then
     if jsonb_array_length(c.spans)=0 then raise exception 'short_clock'; end if;
     -- Each segment is inserted under the normal constraints, triggers and audit.
     for part in select jsonb_array_elements(c.spans) loop
       s:=(part->>0)::timestamptz; e:=(part->>1)::timestamptz;
       while s<e loop
         boundary:=least(e,(((s at time zone 'Europe/Amsterdam')::date+1)::timestamp at time zone 'Europe/Amsterdam'));
         insert into public.time_entries(user_id,started_at,ended_at,description,category,work_order_id)
           values(uid,s,boundary,c.description,c.category,c.work_order_id);
         s:=boundary;
       end loop;
     end loop;
   end if;
   if act in ('stop','discard') then delete from private.clocks where user_id=uid;
   else update private.clocks set revision=gen_random_uuid(),running=c.running,spans=c.spans where user_id=uid returning * into c;
   end if;
 end if;
 insert into private.operation_log(actor,action,snapshot) values(uid,act,to_jsonb(c));
 return to_jsonb(c.revision);
end $$;
revoke all on function private.clock_action(text,jsonb) from public,anon,authenticated,service_role;

create table private.order_finance(
 order_id uuid primary key references private.work_orders,
 booked date not null check(booked between '2000-01-01' and '2200-01-01'),
 sale_vat int not null check(sale_vat between 0 and 100),
 material_vat int not null check(material_vat between 0 and 100),
 other_cents int check(other_cents between 0 and 999999999),
 hourly_cents int check(hourly_cents between 0 and 999999999),
 revision uuid not null default gen_random_uuid()
);
alter table private.order_finance enable row level security;
revoke all on private.order_finance from public,anon,authenticated,service_role;

create function private.financials(act text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare oid uuid:=(d->>'id')::uuid; w private.work_orders; f private.order_finance;
begin
 if act='finance' then
   return coalesce((select jsonb_agg(jsonb_build_object(
     'id',o.id,'number',o.number,'title',o.title,'status',o.status,'revision',o.revision,
     'created',(o.created at time zone 'Europe/Amsterdam')::date,'settings',to_jsonb(x),
     'sale',o.sale_cents,'materials',o.material_cents,'plan',o.planned_minutes,
     'actual',coalesce((select sum(extract(epoch from (ended_at-started_at))/60)::int from public.time_entries where work_order_id=o.id),0))
     order by o.created desc) from private.work_orders o left join private.order_finance x on x.order_id=o.id),'[]');
 end if;
 select * into w from private.work_orders where id=oid for update;
 if not found or w.revision is distinct from (d->>'revision')::int then raise exception 'stale_record'; end if;
 select * into f from private.order_finance where order_id=oid;
 if f.revision is distinct from (d->>'version')::uuid then raise exception 'stale_record'; end if;
 insert into private.order_finance(order_id,booked,sale_vat,material_vat,other_cents,hourly_cents)
 values(oid,(d->>'booked')::date,(d->>'sale_vat')::int,(d->>'material_vat')::int,(d->>'other')::int,(d->>'hourly')::int)
 on conflict(order_id) do update set booked=excluded.booked,sale_vat=excluded.sale_vat,material_vat=excluded.material_vat,
 other_cents=excluded.other_cents,hourly_cents=excluded.hourly_cents,revision=excluded.revision returning * into f;
 insert into private.operation_log(actor,action,snapshot) values(auth.uid(),act,to_jsonb(f));
 return to_jsonb(f.revision);
end $$;
revoke all on function private.financials(text,jsonb) from public,anon,authenticated,service_role;

create table private.suppliers(
 id uuid primary key default gen_random_uuid(), name text not null check(length(btrim(name)) between 1 and 150),
 contact text not null check(length(contact)<=500), revision uuid not null default gen_random_uuid()
);
create unique index supplier_names on private.suppliers(lower(name));
create table private.replenishment(
 product_id uuid primary key references public.stock_products,
 supplier_id uuid references private.suppliers, sku text check(length(sku) between 1 and 80),
 reference text check(length(reference)<=120), minimum int not null check(minimum between 0 and 1000000),
 target int not null check(target between minimum and 1000000),
 price int check(price between 0 and 999999999),
 revision uuid not null default gen_random_uuid()
);
create unique index unique_sku on private.replenishment(lower(sku));
create index supplier_products on private.replenishment(supplier_id);
alter table private.suppliers enable row level security;
alter table private.replenishment enable row level security;
revoke all on private.suppliers,private.replenishment from public,anon,authenticated,service_role;

create function private.purchasing(act text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare item uuid:=(d->>'id')::uuid; ver uuid:=(d->>'version')::uuid; snap jsonb;
begin
 if act='purchasing' then
   return jsonb_build_object(
     'suppliers',coalesce((select jsonb_agg(to_jsonb(s) order by s.name) from private.suppliers s),'[]'),
     'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from
       (select l.id,l.created,l.snapshot,p.display_name as actor from private.operation_log l
        join public.profiles p on p.id=l.actor where l.action='supplier' order by l.id desc limit 100) h),'[]'),
     'items',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'unit',p.unit,'quantity',p.stock_quantity,
       'category',p.category,'free',p.stock_quantity-coalesce(h.total,0),'rule',to_jsonb(r)) order by p.name)
       from public.stock_products p left join private.replenishment r on r.product_id=p.id
       left join (select product_id,sum(quantity) total from private.event_holds group by product_id) h on h.product_id=p.id
       where p.is_active and private.garage_category(p.category)),'[]'));
 elsif act='supplier' then
   if item is null then
     insert into private.suppliers as s(name,contact) values(btrim(d->>'name'),btrim(d->>'contact')) returning to_jsonb(s) into snap;
   else
     update private.suppliers s set name=btrim(d->>'name'),contact=btrim(d->>'contact'),revision=gen_random_uuid()
       where id=item and revision=ver returning to_jsonb(s) into snap;
   end if;
   if snap is null then raise exception 'stale_record'; end if;
 else
   perform 1 from public.stock_products where id=item and is_active and private.garage_category(category) for update;
   if not found or (select revision from private.replenishment where product_id=item) is distinct from ver then raise exception 'stale_record'; end if;
   insert into private.replenishment as r(product_id,supplier_id,sku,reference,minimum,target,price)
    values(item,(d->>'supplier')::uuid,nullif(btrim(d->>'sku'),''),btrim(d->>'reference'),(d->>'minimum')::int,(d->>'target')::int,(d->>'price')::int)
    on conflict(product_id) do update set supplier_id=excluded.supplier_id,sku=excluded.sku,reference=excluded.reference,
     minimum=excluded.minimum,target=excluded.target,price=excluded.price,revision=excluded.revision returning to_jsonb(r) into snap;
 end if;
 insert into private.operation_log(actor,action,snapshot) values(auth.uid(),act,snap);
 return snap;
end $$;
revoke all on function private.purchasing(text,jsonb) from public,anon,authenticated,service_role;

-- Assignment also grants access to the order, never to its admin-only amounts.
create or replace function private.order_access(oid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_user() and exists(select from private.work_orders w where w.id=oid and
 (private.is_admin() or w.owner_id=auth.uid() or w.tasks @> jsonb_build_array(jsonb_build_object('assignee',auth.uid())) or exists(
   select from private.agenda_events e join private.agenda_guests g on g.event_id=e.id
   where e.work_order_id=w.id and not e.cancelled and g.user_id=auth.uid())));
$$;

create or replace function private.orders(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare oid uuid:=(p_data->>'id')::uuid; adm boolean:=private.is_admin(); w private.work_orders;
 cid uuid:=(p_data->>'customer_id')::uuid; vid uuid:=(p_data->>'vehicle_id')::uuid;
 owner uuid:=(p_data->>'owner_id')::uuid; idx int; label text; payload jsonb; assignee uuid; person text; priority text; deadline date; notes text;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='tasks' then
   return coalesce((select jsonb_agg(t.item||jsonb_build_object('id',o.id,'number',o.number,'title',o.title,
     'status',o.status,'index',t.pos-1,'revision',o.revision)
     order by t.item->>'due' nulls last,o.number,t.pos)
    from private.work_orders o cross join lateral jsonb_array_elements(o.tasks) with ordinality t(item,pos)
    where adm or (t.item->>'assignee'=auth.uid()::text and private.order_access(o.id))),'[]');
 end if;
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
   if p_data->>'status' in ('done','cancelled') and exists(select from private.clocks k join public.profiles p on p.id=k.user_id where k.work_order_id=oid and p.is_active)
     then raise exception 'open_clock'; end if;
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
  elsif p_action in ('task','assign') then
   label:=btrim(p_data->>'label');
   priority:=coalesce(p_data->>'priority','normal'); notes:=btrim(coalesce(p_data->>'notes',''));
   deadline:=nullif(p_data->>'due','')::date; assignee:=nullif(p_data->>'assignee','')::uuid;
   if label is null or length(label) not between 1 and 200 or length(notes)>1000 or
     priority not in ('low','normal','high') or deadline not between '2000-01-01' and '2200-01-01' then raise exception 'invalid_task'; end if;
   if assignee is not null then
     select display_name into person from public.profiles where id=assignee and is_active for share;
     if not found then raise exception 'invalid_owner'; end if;
   end if;
   payload:=jsonb_build_object('label',label,'priority',priority,'notes',notes,'due',deadline,'assignee',assignee,'person',person);
   if p_action='task' then
     w.tasks:=w.tasks||jsonb_build_array(payload||jsonb_build_object('done',false));
   else
     idx:=(p_data->>'index')::int;
     if idx is null or idx<0 or idx>=jsonb_array_length(w.tasks) then raise exception 'invalid_task'; end if;
     w.tasks:=jsonb_set(w.tasks,array[idx::text],(w.tasks->idx)||payload);
   end if;
  elsif p_action in ('toggle','remove') then
   idx:=(p_data->>'index')::int;
   if idx is null or idx<0 or idx>=jsonb_array_length(w.tasks) then raise exception 'invalid_task'; end if;
   if not adm and (w.tasks->idx->>'assignee') is not null and w.tasks->idx->>'assignee'<>auth.uid()::text then
     raise exception 'access_denied' using errcode='42501'; end if;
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

create function private.operations(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if private.active_user() is not true then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action in ('clock','start','pause','resume','stop','discard') then
   return private.clock_action(p_action,p_data);
 end if;
 if private.is_admin() is not true then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action in ('finance','save_finance') then return private.financials(p_action,p_data); end if;
 if p_action in ('purchasing','supplier','rule') then return private.purchasing(p_action,p_data); end if;
 raise exception 'invalid_action';
end $$;
create function public.operations(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.operations(p_action,p_data);
$$;
revoke all on function private.operations(text,jsonb),public.operations(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.operations(text,jsonb),public.operations(text,jsonb) to authenticated;
