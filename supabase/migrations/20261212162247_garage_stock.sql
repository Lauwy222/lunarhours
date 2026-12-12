-- Keep legacy categories valid, but use workshop categories for garage inventory.
create function private.garage_category(value text) returns boolean language sql immutable set search_path='' as $$
 select value in ('material','part','fibres','starlight','wiring','lighting','film','trim');
$$;
revoke all on function private.garage_category(text) from public,anon,authenticated;
alter table public.stock_products drop constraint stock_products_category_check,
 add constraint stock_products_category_check check(category in ('water','soft_drink','energy_drink','coffee_tea','drink','snack','food','other','material','part','fibres','starlight','wiring','lighting','film','trim'));

create or replace function private.protect_holds() returns trigger language plpgsql security definer set search_path='' as $$
declare held bigint;
begin
 select coalesce(sum(quantity),0) into held from private.event_holds where product_id=new.id;
 if new.stock_quantity<held or (held>0 and (not new.is_active or not private.garage_category(new.category) or new.unit<>old.unit))
 then raise exception 'reserved_stock'; end if;
 return new;
end;
$$;

create or replace function private.workshop(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
    ) h on h.product_id=p.id where private.garage_category(p.category) and p.is_active),'[]'),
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
 if not found or not prod.is_active or not private.garage_category(prod.category) then raise exception 'invalid_product'; end if;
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

-- Only the six unclassified articles confirmed in this shop. Quantities and movements are unchanged.
update public.stock_products set category=case
 when name in ('16 FIBERS','56 FIBERS') then 'fibres'
 when name='Verlengkabel' then 'wiring'
 else 'starlight' end, updated_at=now()
 where category='other' and catalog_source is null and name in ('16 FIBERS','56 FIBERS','Ster-Aanstuur','Ster-Hoofdmodule','Ster-Vallend','Verlengkabel');
