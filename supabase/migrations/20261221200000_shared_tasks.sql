-- A template stores task names only. Each application creates independent, unchecked tasks.
create table private.task_templates (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 80),
 revision integer not null default 1,
 steps jsonb not null check(jsonb_array_length(steps) between 1 and 100)
);
create unique index task_template_name on private.task_templates(lower(name));
alter table private.task_templates enable row level security;
revoke all on private.task_templates from public,anon,authenticated,service_role;
insert into private.task_templates(name,steps) values('Sterrenhemel',
 '["Patroon, aantal sterren en opties controleren","Interieur en hemel demonteren","Sterrenpatroon aftekenen","Fibers plaatsen en vastzetten","Lichtmodule en bekabeling installeren","Verlichting en bediening testen","Hemel en interieur terugplaatsen","Eindcontrole en oplevering"]');

create function private.task_steps(raw jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
begin
 if raw is null or jsonb_typeof(raw)<>'array' then raise exception 'invalid_template'; end if;
 if jsonb_array_length(raw) not between 1 and 100 or exists(select from jsonb_array_elements(raw) s
   where jsonb_typeof(s)<>'string' or length(btrim(s#>>'{}')) not between 1 and 200 or (s#>>'{}') ~ '[\r\n]')
   then raise exception 'invalid_template'; end if;
 return (select jsonb_agg(btrim(s.val) order by s.pos) from jsonb_array_elements_text(raw) with ordinality s(val,pos));
end $$;
revoke all on function private.task_steps(jsonb) from public,anon,authenticated,service_role;

create or replace function private.order_access(oid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_user() and exists(select from private.work_orders w where w.id=oid and
 (private.is_admin() or w.owner_id=auth.uid() or w.tasks @> jsonb_build_array(jsonb_build_object('assignee',auth.uid())) or
  w.tasks @> jsonb_build_array(jsonb_build_object('assignees',jsonb_build_array(auth.uid()))) or exists(
   select from private.agenda_events e join private.agenda_guests g on g.event_id=e.id
   where e.work_order_id=w.id and not e.cancelled and g.user_id=auth.uid())));
$$;

create or replace function private.orders_before_bookings(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare oid uuid:=(p_data->>'id')::uuid; adm boolean:=private.is_admin(); w private.work_orders;
 cid uuid:=(p_data->>'customer_id')::uuid; vid uuid:=(p_data->>'vehicle_id')::uuid;
 owner uuid:=(p_data->>'owner_id')::uuid; idx int; label text; payload jsonb; ids uuid[]; names text[]; v_steps jsonb; tpl private.task_templates; priority text; deadline date; notes text;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action in ('templates','save_template','delete_template') then
   if adm is not true then raise exception 'access_denied' using errcode='42501'; end if;
   if p_action='templates' then
     return coalesce((select jsonb_agg(to_jsonb(s) order by s.name) from private.task_templates s),'[]');
   end if;
   if p_action='delete_template' then
     delete from private.task_templates where id=oid and revision=(p_data->>'revision')::int;
     if not found then raise exception 'stale_template'; end if;
     return to_jsonb(oid);
   end if;
   v_steps:=private.task_steps(p_data->'steps');
   label:=btrim(p_data->>'name');
   if label is null or length(label) not between 1 and 80 then raise exception 'invalid_template'; end if;
   begin
     if oid is null then
       insert into private.task_templates(name,steps) values(label,v_steps) returning * into tpl;
     else
       update private.task_templates set name=label,steps=v_steps,revision=revision+1
         where id=oid and revision=(p_data->>'revision')::int returning * into tpl;
       if not found then raise exception 'stale_template'; end if;
     end if;
   exception when unique_violation then raise exception 'duplicate_template';
   end;
   return to_jsonb(tpl.id);
 end if;
 if p_action='tasks' then
   return coalesce((select jsonb_agg(t.item||jsonb_build_object('id',o.id,'number',o.number,'title',o.title,
     'status',o.status,'index',t.pos-1,'revision',o.revision)
     order by t.item->>'due' nulls last,o.number,t.pos)
    from private.work_orders o cross join lateral jsonb_array_elements(o.tasks) with ordinality t(item,pos)
    where adm or ((t.item->>'assignee'=auth.uid()::text or t.item->'assignees' ? auth.uid()::text) and private.order_access(o.id))),'[]');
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
  elsif p_action in ('task','assign','apply_template') then
   if p_data ? 'assignees' then
     if jsonb_typeof(p_data->'assignees')<>'array' then raise exception 'invalid_owner'; end if;
     ids:=array(select distinct value::uuid from jsonb_array_elements_text(p_data->'assignees'));
   else
     ids:=array_remove(array[nullif(p_data->>'assignee','')::uuid],null);
   end if;
   perform 1 from public.profiles where id=any(ids) and is_active for share;
   select array_agg(p.id order by p.display_name,p.id),array_agg(p.display_name order by p.display_name,p.id)
     into ids,names from public.profiles p where p.id=any(ids) and p.is_active
     having count(*)=cardinality(ids);
   if not found then raise exception 'invalid_owner'; end if;
   payload:=jsonb_build_object('assignee',ids[1],'person',array_to_string(names,', '),
      'assignees',coalesce(ids,'{}'),'names',coalesce(names,'{}'));
   if p_action='apply_template' then
     v_steps:=private.task_steps(p_data->'steps');
     if jsonb_array_length(w.tasks)+jsonb_array_length(v_steps)>100 then raise exception 'too_many_tasks'; end if;
     w.tasks:=w.tasks||(select jsonb_agg(payload||jsonb_build_object('label',s.val,'done',false,'priority','normal',
       'due',null,'notes','') order by s.pos) from jsonb_array_elements_text(v_steps) with ordinality s(val,pos));
   else
   label:=btrim(p_data->>'label');
   priority:=coalesce(p_data->>'priority','normal'); notes:=btrim(coalesce(p_data->>'notes',''));
   deadline:=nullif(p_data->>'due','')::date;
   if label is null or length(label) not between 1 and 200 or length(notes)>1000 or
     priority not in ('low','normal','high') or deadline not between '2000-01-01' and '2200-01-01' then raise exception 'invalid_task'; end if;
   payload:=payload||jsonb_build_object('label',label,'priority',priority,'notes',notes,'due',deadline);
   if p_action='task' then
     if jsonb_array_length(w.tasks)>=100 then raise exception 'too_many_tasks'; end if;
     w.tasks:=w.tasks||jsonb_build_array(payload||jsonb_build_object('done',false));
   else
     idx:=(p_data->>'index')::int;
     if idx is null or idx<0 or idx>=jsonb_array_length(w.tasks) then raise exception 'invalid_task'; end if;
     w.tasks:=jsonb_set(w.tasks,array[idx::text],(w.tasks->idx)||payload);
   end if;
   end if;
  elsif p_action in ('toggle','remove') then
   idx:=(p_data->>'index')::int;
   if idx is null or idx<0 or idx>=jsonb_array_length(w.tasks) then raise exception 'invalid_task'; end if;
   if not adm and (w.tasks->idx->>'assignee') is not null and w.tasks->idx->>'assignee'<>auth.uid()::text
      and not coalesce(w.tasks->idx->'assignees' ? auth.uid()::text,false) then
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
