alter table private.vehicles
 add column interior_color text not null default '' check(length(interior_color)<=80),
 add column roof text not null default '' check(roof in ('','solid','panorama','sliding','tilting','panorama_sliding','convertible','other')),
 add column vehicle_options text[] not null default '{}' check(cardinality(vehicle_options)<=6 and
   vehicle_options <@ array['shade','roof_rails','black_headliner','star_headliner','ambient','heated_seats']::text[]),
 add column body_type text not null default '' check(length(body_type)<=80),
 add column first_registration date check(first_registration between date '1885-01-01' and date '2100-12-31'),
 add column rdw_variant text not null default '' check(length(rdw_variant)<=120),
 add column rdw_version text not null default '' check(length(rdw_version)<=120);

-- Retain the existing access checks, including the single vehicle visible to an invited member.
create or replace function private.crm(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid:=(p_data->>'customer_id')::uuid; vid uuid:=(p_data->>'vehicle_id')::uuid;
 eid uuid:=(p_data->>'event_id')::uuid; c private.customers; v private.vehicles;
 creating boolean:=cid is null;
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
   if creating then
     if jsonb_typeof(p_data->'vehicle') is distinct from 'object' then raise exception 'vehicle_required'; end if;
     -- A duplicate or invalid first vehicle rolls back the customer as well.
     perform private.crm('save_vehicle', (p_data->'vehicle') || jsonb_build_object('customer_id',cid,'vehicle_id',null));
   end if;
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
     -- The customer row lock above serializes concurrent archival requests.
     if exists(select from private.vehicles where customer_id=cid and id=vid and not archived)
       and not exists(select from private.vehicles where customer_id=cid and id<>vid and not archived)
       then raise exception 'last_vehicle'; end if;
     update private.vehicles set archived=not archived,revision=revision+1 where id=vid and customer_id=cid and revision=ver;
     if not found then raise exception 'stale_record'; end if;
   else
     if vid is null then insert into private.vehicles(customer_id,make,model)
      values(cid,btrim(p_data->>'make'),btrim(p_data->>'model')) returning id,revision into vid,ver; end if;
     update private.vehicles set make=btrim(p_data->>'make'),model=btrim(p_data->>'model'),variant=btrim(p_data->>'variant'),
      year=nullif(p_data->>'year','')::int,plate=upper(btrim(p_data->>'plate')),vin=upper(btrim(p_data->>'vin')),
      color=btrim(p_data->>'color'),notes=btrim(p_data->>'notes'),revision=revision+1,
      interior_color=coalesce(btrim(p_data->>'interior_color'),interior_color),
      roof=coalesce(p_data->>'roof',roof),
      vehicle_options=case when p_data?'vehicle_options' then array(select distinct jsonb_array_elements_text(p_data->'vehicle_options')) else vehicle_options end,
      body_type=coalesce(btrim(p_data->>'body_type'),body_type),
      first_registration=case when p_data?'first_registration' then nullif(p_data->>'first_registration','')::date else first_registration end,
      rdw_variant=coalesce(btrim(p_data->>'rdw_variant'),rdw_variant),
      rdw_version=coalesce(btrim(p_data->>'rdw_version'),rdw_version)
      where id=vid and customer_id=cid and revision=ver and not archived returning * into v;
     if not found then raise exception 'stale_record'; end if;
   end if;
   return to_jsonb(vid);
 end if;
 raise exception 'invalid_action';
end;
$$;
