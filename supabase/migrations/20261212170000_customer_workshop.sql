-- Customer and vehicle records stay out of PostgREST table endpoints.
create table private.customers (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 120),
 company text not null default '' check(length(company)<=120),
 email text not null default '' check(length(email)<=254),
 phone text not null default '' check(length(phone)<=40),
 address text not null default '' check(length(address)<=240),
 notes text not null default '' check(length(notes)<=3000),
 archived boolean not null default false, revision int not null default 1
);
create table private.vehicles (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references private.customers(id),
 make text not null check(length(btrim(make)) between 1 and 60),
 model text not null check(length(btrim(model)) between 1 and 80),
 variant text not null default '' check(length(variant)<=120),
 year int check(year between 1885 and 2100),
 plate text not null default '' check(length(plate)<=24),
 color text not null default '' check(length(color)<=60),
 vin text not null default '' check(length(vin)<=32),
 notes text not null default '' check(length(notes)<=2000),
 revision int not null default 1, archived boolean not null default false,
 unique(customer_id,id)
);
create unique index vehicle_plate on private.vehicles(regexp_replace(upper(plate),'[^A-Z0-9]','','g'))
 where plate<>'' and not archived;
create unique index vehicle_vin on private.vehicles(upper(vin)) where vin<>'' and not archived;
alter table private.agenda_events
 add column customer_id uuid references private.customers(id),
 add column vehicle_id uuid,
 add column customer_brief text not null default '' check(length(customer_brief)<=2000),
 add constraint valid_event_customer check ((customer_id is null or category='customer') and (vehicle_id is null or customer_id is not null)),
 add constraint event_vehicle foreign key(customer_id,vehicle_id) references private.vehicles(customer_id,id);
create index agenda_customer on private.agenda_events(customer_id,starts);
alter table public.stock_products drop constraint stock_products_category_check,
 add constraint stock_products_category_check check(category in ('water','soft_drink','energy_drink','coffee_tea','drink','snack','food','other','material','part'));
create table private.event_holds(
 event_id uuid references private.agenda_events not null, product_id uuid references public.stock_products not null,
 quantity int not null check(quantity between 1 and 100000), primary key(event_id,product_id)
);
create index held_product on private.event_holds(product_id);
create table private.event_use(
 movement_id uuid primary key references public.stock_movements, event_id uuid not null references private.agenda_events
);
create index used_event on private.event_use(event_id);
alter table private.customers enable row level security;
alter table private.vehicles enable row level security;
alter table private.event_holds enable row level security;
alter table private.event_use enable row level security;
revoke all on private.customers,private.vehicles,private.event_holds,private.event_use from public,anon,authenticated,service_role;

create function private.event_access(eid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_admin() or (private.active_user() and exists(select from private.agenda_guests where event_id=eid and user_id=auth.uid()));
$$;

create function private.crm(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid:=(p_data->>'customer_id')::uuid; vid uuid:=(p_data->>'vehicle_id')::uuid;
 eid uuid:=(p_data->>'event_id')::uuid; c private.customers; v private.vehicles;
 adm boolean:=private.is_admin(); ver int:=(p_data->>'revision')::int;
begin
 if not private.active_user() or (not adm and p_action is distinct from 'detail') then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='list' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'company',x.company,'phone',x.phone,
    'email',x.email,'archived',x.archived,'vehicles',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'make',a.make,'model',a.model,
    'plate',a.plate,'archived',a.archived,'year',a.year) order by a.make,a.model) from private.vehicles a where a.customer_id=x.id),'[]'))
    order by x.name,x.id) from private.customers x),'[]');
 elsif p_action='detail' then
   if not adm then
     select vehicle_id into vid from private.agenda_events where id=eid and customer_id=cid and not cancelled and private.event_access(id);
     if not found then raise exception 'access_denied' using errcode='42501'; end if;
   end if;
   select * into c from private.customers where id=cid and (adm or not archived);
   if not found then raise exception 'access_denied' using errcode='42501'; end if;
   return jsonb_build_object('customer',case when adm then to_jsonb(c) else to_jsonb(c)-'address'-'notes' end,
   'vehicles',coalesce((select jsonb_agg(case when adm then to_jsonb(a) else to_jsonb(a)-'vin' end order by a.archived,a.make,a.model)
     from private.vehicles a where a.customer_id=cid and (adm or a.id=vid)),'[]'),
   'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'starts',e.starts,'ends',e.ends,'vehicle_id',e.vehicle_id,
    'cancelled',e.cancelled,'customer_brief',e.customer_brief) order by e.starts desc)
    from private.agenda_events e where e.customer_id=cid and (adm or e.id=eid)),'[]'));
 elsif p_action='save_customer' then
   if cid is null then insert into private.customers(name) values(btrim(p_data->>'name')) returning id,revision into cid,ver; end if;
   update private.customers set name=btrim(p_data->>'name'),phone=btrim(p_data->>'phone'),email=btrim(p_data->>'email'),
    company=btrim(p_data->>'company'),address=btrim(p_data->>'address'),notes=btrim(p_data->>'notes'),revision=revision+1
    where id=cid and revision=ver and not archived returning * into c;
   if not found then raise exception 'stale_record'; end if;
   return to_jsonb(cid);
 elsif p_action='archive_customer' then
   perform 1 from private.customers where id=cid and revision=ver for update;
   if not found then raise exception 'stale_record'; end if;
   if exists(select from private.agenda_events where customer_id=cid and ends>now() and not cancelled) then raise exception 'upcoming_event'; end if;
   update private.customers set archived=not archived,revision=revision+1 where id=cid;
   return to_jsonb(cid);
 elsif p_action in ('save_vehicle','archive_vehicle') then
   perform 1 from private.customers where id=cid and not archived for update;
   if not found then raise exception 'stale_record'; end if;
   if p_action='archive_vehicle' then
     if exists(select from private.agenda_events where vehicle_id=vid and ends>now() and not cancelled) then raise exception 'upcoming_event'; end if;
     update private.vehicles set archived=not archived,revision=revision+1 where id=vid and customer_id=cid and revision=ver;
     if not found then raise exception 'stale_record'; end if;
   else
     if vid is null then insert into private.vehicles(customer_id,make,model)
      values(cid,btrim(p_data->>'make'),btrim(p_data->>'model')) returning id,revision into vid,ver; end if;
     update private.vehicles set make=btrim(p_data->>'make'),model=btrim(p_data->>'model'),variant=btrim(p_data->>'variant'),
      year=nullif(p_data->>'year','')::int,plate=upper(btrim(p_data->>'plate')),vin=upper(btrim(p_data->>'vin')),
      color=btrim(p_data->>'color'),notes=btrim(p_data->>'notes'),revision=revision+1
      where id=vid and customer_id=cid and revision=ver and not archived returning * into v;
     if not found then raise exception 'stale_record'; end if;
   end if;
   return to_jsonb(vid);
 end if;
 raise exception 'invalid_action';
end;
$$;

-- Preserve the existing RSVP transaction and history while binding the selected customer and vehicle.
alter function private.agenda_action(text,jsonb) rename to agenda_core;
revoke all on function private.agenda_core(text,jsonb) from public,anon,authenticated;
create function private.agenda_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare eid uuid:=(p_data->>'id')::uuid; cid uuid:=(p_data->>'customer_id')::uuid;
 vid uuid:=(p_data->>'vehicle_id')::uuid; cname text; result jsonb; ev private.agenda_events;
begin
 if p_action in ('create','edit') then
   if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
   if p_action='edit' then
     select * into ev from private.agenda_events where id=eid for update;
     if ev.customer_id is not null and not (p_data?'customer_id') then raise exception 'stale_event'; end if;
     if (cid is distinct from ev.customer_id or vid is distinct from ev.vehicle_id) and
       (exists(select from private.event_use where event_id=eid) or exists(select from private.event_holds where event_id=eid))
       then raise exception 'linked_stock'; end if;
   end if;
   if cid is not null then
     select name into cname from private.customers where id=cid and not archived for share;
     if not found or p_data->>'category' is distinct from 'customer' then raise exception 'invalid_customer'; end if;
     p_data:=p_data||jsonb_build_object('customer',cname);
   end if;
   if vid is not null and not exists(select from private.vehicles where id=vid and customer_id=cid and not archived) then raise exception 'invalid_vehicle'; end if;
 end if;
 result:=private.agenda_core(p_action,p_data);
 if p_action in ('create','edit') then
   update private.agenda_events set customer_id=cid,vehicle_id=vid,customer_brief=case when category='customer' then coalesce(btrim(p_data->>'customer_brief'),'') else '' end
   where id=eid returning * into ev;
   update private.agenda_history set snapshot=snapshot||to_jsonb(ev) where event_id=eid and action=p_action and (snapshot->>'revision')::int=ev.revision;
 elsif p_action='cancel' then
   delete from private.event_holds where event_id=eid;
 end if;
 return result;
end;
$$;

alter function private.agenda_read(timestamptz,timestamptz) rename to agenda_base;
revoke all on function private.agenda_base(timestamptz,timestamptz) from public,anon,authenticated;
create function private.agenda_read(p_from timestamptz,p_until timestamptz) returns jsonb
language sql stable security definer set search_path='' as $$
 with schedule as (select private.agenda_base(p_from,p_until) as data)
 select jsonb_set(data,'{events}',coalesce((select jsonb_agg(item||jsonb_build_object(
   'customer',coalesce(c.name,item->>'customer'),'vehicle',nullif(concat_ws(' ',v.make,v.model,nullif(v.plate,'')),'')) order by seq)
   from jsonb_array_elements(data->'events') with ordinality as x(item,seq)
   left join private.customers c on c.id=(item->>'customer_id')::uuid
   left join private.vehicles v on v.id=(item->>'vehicle_id')::uuid),'[]')) from schedule;
$$;

-- The stock row serialises reservations with the existing stock movement function.
create function private.protect_holds() returns trigger language plpgsql security definer set search_path='' as $$
declare held bigint;
begin
 select coalesce(sum(quantity),0) into held from private.event_holds where product_id=new.id;
 if new.stock_quantity<held or (held>0 and (not new.is_active or new.category not in ('material','part') or new.unit<>old.unit))
 then raise exception 'reserved_stock'; end if;
 return new;
end;
$$;
create trigger protect_holds before update of stock_quantity,is_active,category,unit on public.stock_products
 for each row execute function private.protect_holds();

create function private.workshop(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid:=(p_data->>'event_id')::uuid; pid uuid:=(p_data->>'product_id')::uuid;
 mid uuid:=(p_data->>'request_id')::uuid; qty int:=(p_data->>'quantity')::int;
 ev private.agenda_events; prod public.stock_products; held bigint; mine int; prior public.stock_movements;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='summary' then
   return jsonb_build_object(
   'totals',coalesce((select jsonb_object_agg(t.product_id,t.n) from (select product_id,sum(quantity) n from private.event_holds group by product_id) t),'{}'),
   'holds',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'starts',e.starts,'quantity',h.quantity,'product_id',h.product_id) order by e.starts)
    from private.event_holds h join private.agenda_events e on e.id=h.event_id where private.event_access(e.id)),'[]'),
   'links',coalesce((select jsonb_object_agg(u.movement_id,jsonb_build_object('id',e.id,'title',e.title,'starts',e.starts))
    from private.event_use u join private.agenda_events e on e.id=u.event_id join public.stock_movements m on m.id=u.movement_id
    where private.event_access(e.id) and (private.is_admin() or m.actor_id=auth.uid())
    and m.created_at>=(p_data->>'from')::timestamptz and m.created_at<(p_data->>'until')::timestamptz),'{}'));
 end if;
 if not private.event_access(eid) then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='detail' then
   return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'unit',p.unit,
    'free',p.stock_quantity-coalesce(h.total,0),'held',coalesce(h.ours,0)) order by p.name)
    from public.stock_products p left join (
     select product_id,sum(quantity) total,sum(quantity) filter(where event_id=eid) ours from private.event_holds group by product_id
    ) h on h.product_id=p.id where p.category in ('material','part') and p.is_active),'[]'),
   'usage',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.product_name_snapshot,'unit',p.unit,'quantity',-m.delta,
    'reversed',exists(select from public.stock_movements r where r.reverses_id=m.id),'actor',a.display_name,'created',m.created_at) order by m.created_at desc)
    from private.event_use u join public.stock_movements m on m.id=u.movement_id join public.stock_products p on p.id=m.product_id
     join public.profiles a on a.id=m.actor_id where u.event_id=eid),'[]'));
 end if;
 if p_action is null or p_action not in ('reserve','consume') or qty is null or qty not between 0 and 100000 then raise exception 'invalid_action'; end if;
 if p_action='reserve' and not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 select * into ev from private.agenda_events where id=eid for update;
 if not found or ev.cancelled or ev.revision is distinct from (p_data->>'revision')::int then raise exception 'stale_event'; end if;
 if not private.event_access(eid) then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='consume' then
   if qty=0 or mid is null then raise exception 'invalid_action'; end if;
   perform pg_advisory_xact_lock(hashtextextended(mid::text,0));
   select * into prior from public.stock_movements where id=mid;
   if found then
     if prior.actor_id=auth.uid() and prior.product_id=pid and prior.delta=-qty and exists(select from private.event_use where movement_id=mid and event_id=eid)
     then return to_jsonb(mid); end if;
     raise exception 'request_conflict';
   end if;
 end if;
 select * into prod from public.stock_products where id=pid for update;
 if not found or not prod.is_active or prod.category not in ('material','part') then raise exception 'invalid_product'; end if;
 select coalesce(sum(quantity) filter(where event_id<>eid),0),coalesce(sum(quantity) filter(where event_id=eid),0)
 into held,mine from private.event_holds where product_id=pid;
 if mine is distinct from (p_data->>'expected')::int then raise exception 'stale_hold'; end if;
 if qty+held>prod.stock_quantity then raise exception 'reserved_stock'; end if;
 delete from private.event_holds where product_id=pid and event_id=eid;
 if p_action='reserve' and qty>0 then
    insert into private.event_holds(event_id,product_id,quantity) values(eid,pid,qty);
 elsif p_action='consume' then
    perform private.move_stock(mid,pid,'consume',-qty,'Werkplaatsverbruik',null);
    insert into private.event_use(movement_id,event_id) values(mid,eid);
 end if;
 insert into private.agenda_history(actor,event_id,action,snapshot) values(auth.uid(),eid,p_action,jsonb_build_object(
 'product',pid,'quantity',qty,'previous',mine,'movement',mid));
 return 'true';
end;
$$;

create or replace function public.agenda_read(p_from timestamptz,p_until timestamptz) returns jsonb language sql stable security invoker set search_path='' as $$
 select private.agenda_read(p_from,p_until);
$$;
create or replace function public.agenda_action(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.agenda_action(p_action,p_data);
$$;
create function public.crm(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.crm(p_action,p_data);
$$;
create function public.workshop(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.workshop(p_action,p_data);
$$;
revoke all on function private.protect_holds(),private.event_access(uuid),private.crm(text,jsonb),public.crm(text,jsonb),
 private.workshop(text,jsonb),public.workshop(text,jsonb),private.agenda_action(text,jsonb),private.agenda_read(timestamptz,timestamptz)
 from public,anon,authenticated;
grant execute on function private.crm(text,jsonb),public.crm(text,jsonb),private.workshop(text,jsonb),public.workshop(text,jsonb),
 private.agenda_action(text,jsonb),private.agenda_read(timestamptz,timestamptz) to authenticated;
