create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create extension if not exists btree_gist with schema extensions;

create table public.profiles (
 id uuid primary key references auth.users(id),
 display_name text not null check (length(btrim(display_name)) between 1 and 120),
 role text not null default 'member' check (role in ('member','admin')),
 is_active boolean not null default false,
 created_at timestamptz not null default now()
);
create function private.active_user() returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and is_active
 and (role='member' or (auth.jwt()->>'aal')='aal2'));
$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and is_active and role='admin'
 and (auth.jwt()->>'aal')='aal2');
$$;
create function private.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id,display_name) values(new.id,'Nieuw teamlid');
 return new;
end $$;
create trigger auth_new_profile after insert on auth.users for each row execute function private.new_profile();

create table public.time_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id),
 started_at timestamptz not null,
 ended_at timestamptz not null,
 description text not null check(length(btrim(description)) between 1 and 500),
 notes text check(length(notes)<=1000),
 category text not null check(category in ('customer','internal','private')),
 customer_reference text check(length(customer_reference)<=120),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(ended_at>started_at),
 check(date_trunc('minute',started_at)=started_at and date_trunc('minute',ended_at)=ended_at),
 check(customer_reference is null or category='customer'),
 exclude using gist (user_id with =, tstzrange(started_at,ended_at,'[)') with &&)
);
create index time_entries_user_start on public.time_entries(user_id,started_at);
create index time_entries_start on public.time_entries(started_at);
create table public.time_entry_audit (
 id uuid primary key default gen_random_uuid(),
 entry_id uuid not null,
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('insert','update','delete')),
 old_data jsonb, new_data jsonb, created_at timestamptz not null default now()
);
create index time_audit_created on public.time_entry_audit(created_at);
create index time_audit_actor on public.time_entry_audit(actor_id);
create function private.validate_entry() returns trigger language plpgsql set search_path = '' as $$
declare s timestamp; e timestamp;
begin
 if tg_op='UPDATE' and (new.id<>old.id or new.user_id<>old.user_id or new.created_at<>old.created_at) then
  raise exception 'immutable_entry_fields' using errcode='23514';
 end if;
 s := new.started_at at time zone 'Europe/Amsterdam';
 e := new.ended_at at time zone 'Europe/Amsterdam';
 if new.ended_at>now() or not (e::date=s::date or e=date_trunc('day',s)+interval '1 day') then
  raise exception 'invalid_entry_time' using errcode='23514';
 end if;
 new.description:=btrim(new.description);
 new.notes:=nullif(btrim(new.notes),'');
 new.customer_reference:=nullif(btrim(new.customer_reference),'');
 if tg_op='INSERT' then new.created_at:=now(); end if;
 new.updated_at:=now();
 return new;
end $$;
create trigger validate_entry before insert or update on public.time_entries for each row execute function private.validate_entry();
create function private.audit_entry() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.time_entry_audit(entry_id,actor_id,action,old_data,new_data)
 values(coalesce(new.id,old.id),auth.uid(),lower(tg_op),
 case when tg_op<>'INSERT' then to_jsonb(old) end,case when tg_op<>'DELETE' then to_jsonb(new) end);
 return coalesce(new,old);
end $$;
create trigger audit_entry after insert or update or delete on public.time_entries for each row execute function private.audit_entry();

create table public.monthly_weights (
 month date primary key check(extract(day from month)=1),
 customer_weight smallint not null check(customer_weight between 0 and 100),
 internal_weight smallint not null check(internal_weight between 0 and 100),
 private_weight smallint not null check(private_weight between 0 and 100),
 pool_cents bigint check(pool_cents between 0 and 9000000000000),
 updated_by uuid not null references public.profiles(id) default auth.uid(),
 updated_at timestamptz not null default now()
);
create table public.monthly_weights_audit (
 id uuid primary key default gen_random_uuid(), month date not null,
 actor_id uuid not null references public.profiles(id), action text not null,
 old_data jsonb, new_data jsonb, created_at timestamptz not null default now()
);
create index weights_audit_created on public.monthly_weights_audit(created_at);
create index weights_audit_actor on public.monthly_weights_audit(actor_id);
create index weights_updated_by on public.monthly_weights(updated_by);
create function private.validate_weights() returns trigger language plpgsql set search_path = '' as $$
begin
 if tg_op='UPDATE' and new.month<>old.month then raise exception 'immutable_month' using errcode='23514'; end if;
 new.updated_by:=auth.uid(); new.updated_at:=now(); return new;
end $$;
create trigger validate_weights before insert or update on public.monthly_weights for each row execute function private.validate_weights();
create function private.audit_weights() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.monthly_weights_audit(month,actor_id,action,old_data,new_data)
 values(new.month,auth.uid(),lower(tg_op),case when tg_op='UPDATE' then to_jsonb(old) end,to_jsonb(new));
 return new;
end $$;
create trigger audit_weights after insert or update on public.monthly_weights for each row execute function private.audit_weights();

create table public.stock_products (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 120),
 unit text not null check(length(btrim(unit)) between 1 and 40),
 is_active boolean not null default true,
 stock_quantity bigint not null default 0 check(stock_quantity between 0 and 9000000000000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index stock_product_name on public.stock_products(lower(name));
create table public.stock_movements (
 id uuid primary key,
 product_id uuid not null references public.stock_products(id),
 product_name_snapshot text not null,
 actor_id uuid not null references public.profiles(id),
 kind text not null check(kind in ('consume','add','adjust','reverse')),
 delta bigint not null check(delta<>0 and abs(delta)<=100000),
 notes text check(length(notes)<=500),
 reverses_id uuid unique references public.stock_movements(id),
 created_at timestamptz not null default now(),
 check((kind='consume' and delta<0 and reverses_id is null) or
       (kind='add' and delta>0 and reverses_id is null) or
       (kind='adjust' and reverses_id is null and length(btrim(notes))>0) or
       (kind='reverse' and reverses_id is not null and length(btrim(notes))>0)),
 check(kind not in ('adjust','reverse') or notes is not null)
);
create index stock_product_date on public.stock_movements(product_id,created_at);
create index stock_actor_date on public.stock_movements(actor_id,created_at);
create function private.owns_movement(p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select private.active_user() and exists(select 1 from public.stock_movements where id=p_id and actor_id=auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.time_entries enable row level security;
alter table public.time_entry_audit enable row level security;
alter table public.monthly_weights enable row level security;
alter table public.monthly_weights_audit enable row level security;
alter table public.stock_products enable row level security;
alter table public.stock_movements enable row level security;

create policy profile_read on public.profiles for select to authenticated using
 ((id=(select auth.uid()) and is_active) or (select private.is_admin()));
create policy entry_read on public.time_entries for select to authenticated using
 ((select private.active_user()) and (user_id=(select auth.uid()) or (select private.is_admin())));
create policy entry_insert on public.time_entries for insert to authenticated with check
 ((select private.active_user()) and (user_id=(select auth.uid()) or (select private.is_admin())));
create policy entry_update on public.time_entries for update to authenticated using
 ((select private.active_user()) and (user_id=(select auth.uid()) or (select private.is_admin())))
 with check ((select private.active_user()) and (user_id=(select auth.uid()) or (select private.is_admin())));
create policy entry_delete on public.time_entries for delete to authenticated using
 ((select private.active_user()) and (user_id=(select auth.uid()) or (select private.is_admin())));
create policy entry_audit_read on public.time_entry_audit for select to authenticated using ((select private.is_admin()));
create policy weights_read on public.monthly_weights for select to authenticated using ((select private.is_admin()));
create policy weights_insert on public.monthly_weights for insert to authenticated with check ((select private.is_admin()));
create policy weights_update on public.monthly_weights for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy weights_audit_read on public.monthly_weights_audit for select to authenticated using ((select private.is_admin()));
create policy product_read on public.stock_products for select to authenticated using
 ((select private.active_user()) and (is_active or (select private.is_admin())));
create policy movement_read on public.stock_movements for select to authenticated using
 ((select private.active_user()) and (actor_id=(select auth.uid()) or (select private.is_admin()) or private.owns_movement(reverses_id)));

-- Private implementations; public wrappers are invoker functions with explicit grants.
create function private.manage_product(p_id uuid, p_name text, p_unit text, p_active boolean)
returns public.stock_products language plpgsql security definer set search_path = '' as $$
declare result public.stock_products;
begin
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_id is null then
  insert into public.stock_products(name,unit,is_active) values(btrim(p_name),btrim(p_unit),p_active) returning * into result;
 else
  select * into result from public.stock_products where id=p_id for update;
  if not found then raise exception 'product_not_found'; end if;
  if result.unit<>btrim(p_unit) and exists(select 1 from public.stock_movements where product_id=p_id) then
   raise exception 'unit_locked' using errcode='23514';
  end if;
  update public.stock_products set name=btrim(p_name),unit=btrim(p_unit),is_active=p_active,updated_at=now()
  where id=p_id returning * into result;
 end if;
 return result;
end $$;
create function public.manage_product(p_id uuid, p_name text, p_unit text, p_active boolean)
returns public.stock_products language sql set search_path = '' as $$
 select private.manage_product(p_id,p_name,p_unit,p_active);
$$;

create function private.move_stock(p_id uuid, p_product uuid, p_kind text, p_delta bigint, p_notes text default null, p_reverses uuid default null)
returns public.stock_movements language plpgsql security definer set search_path = '' as $$
declare product public.stock_products; prior public.stock_movements; original public.stock_movements; result public.stock_movements; clean_notes text;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_id is null or p_product is null or p_kind is null or p_delta is null or p_delta=0 or p_delta not between -100000 and 100000 then
  raise exception 'invalid_movement' using errcode='23514';
 end if;
 clean_notes:=nullif(btrim(p_notes),'');
 if p_kind not in ('consume','add','adjust','reverse') or
 (p_kind='consume' and p_delta>=0) or (p_kind='add' and p_delta<=0) or
 (p_kind in ('adjust','reverse') and (not private.is_admin() or clean_notes is null)) or
 (p_kind='reverse' and p_reverses is null) or (p_kind<>'reverse' and p_reverses is not null) then
  raise exception 'invalid_movement' using errcode='23514';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into prior from public.stock_movements where id=p_id;
 if found then
  if prior.actor_id=auth.uid() and prior.product_id=p_product and prior.kind=p_kind and prior.delta=p_delta
    and prior.notes is not distinct from clean_notes and prior.reverses_id is not distinct from p_reverses then return prior; end if;
  raise exception 'request_conflict' using errcode='23505';
 end if;
 select * into product from public.stock_products where id=p_product for update;
 if not found then raise exception 'product_not_found'; end if;
 if not product.is_active and p_kind in ('consume','add') then raise exception 'inactive_product' using errcode='23514'; end if;
 if p_kind='reverse' then
  select * into original from public.stock_movements where id=p_reverses;
  if not found or original.product_id<>p_product or original.kind not in ('consume','add') or p_delta<>-original.delta then
   raise exception 'invalid_reversal' using errcode='23514';
  end if;
  if exists(select 1 from public.stock_movements where reverses_id=p_reverses) then raise exception 'already_reversed' using errcode='23505'; end if;
 end if;
 if product.stock_quantity+p_delta<0 then raise exception 'insufficient_stock' using errcode='23514'; end if;
 update public.stock_products set stock_quantity=stock_quantity+p_delta,updated_at=now() where id=p_product;
 insert into public.stock_movements(id,product_id,product_name_snapshot,actor_id,kind,delta,notes,reverses_id)
 values(p_id,p_product,product.name,auth.uid(),p_kind,p_delta,clean_notes,p_reverses) returning * into result;
 return result;
end $$;
create function public.move_stock(p_id uuid, p_product uuid, p_kind text, p_delta bigint, p_notes text default null, p_reverses uuid default null)
returns public.stock_movements language sql set search_path = '' as $$
 select private.move_stock(p_id,p_product,p_kind,p_delta,p_notes,p_reverses);
$$;
-- Report reversals in the ORIGINAL month, even if booked months later.
create function private.stock_report(p_month date)
returns table(user_id uuid, product_id uuid, product_name text, unit text, consumed bigint, added bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if extract(day from p_month)<>1 then raise exception 'invalid_month'; end if;
 return query
 select m.actor_id,m.product_id,p.name,p.unit,
 coalesce(sum(-m.delta) filter(where m.kind='consume' and r.id is null),0)::bigint,
 coalesce(sum(m.delta) filter(where m.kind='add' and r.id is null),0)::bigint
 from public.stock_movements m
 join public.stock_products p on p.id=m.product_id
 left join public.stock_movements r on r.reverses_id=m.id
 where m.kind in ('consume','add')
 and m.created_at >= (p_month::timestamp at time zone 'Europe/Amsterdam')
 and m.created_at < ((p_month+interval '1 month')::timestamp at time zone 'Europe/Amsterdam')
 group by m.actor_id,m.product_id,p.name,p.unit;
end $$;
create function public.stock_report(p_month date)
returns table(user_id uuid, product_id uuid, product_name text, unit text, consumed bigint, added bigint)
language sql stable set search_path = '' as $$ select * from private.stock_report(p_month); $$;

revoke all on public.profiles, public.time_entries, public.time_entry_audit, public.monthly_weights, public.monthly_weights_audit, public.stock_products, public.stock_movements from anon, authenticated;
grant select on public.profiles,public.time_entries,public.time_entry_audit,public.monthly_weights,public.monthly_weights_audit,public.stock_products,public.stock_movements to authenticated;
grant insert(user_id,started_at,ended_at,description,notes,category,customer_reference),
 update(started_at,ended_at,description,notes,category,customer_reference) on public.time_entries to authenticated;
grant delete on public.time_entries to authenticated;
grant insert(month,customer_weight,internal_weight,private_weight,pool_cents),
 update(customer_weight,internal_weight,private_weight,pool_cents) on public.monthly_weights to authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.active_user(),private.is_admin(),private.owns_movement(uuid),
 private.manage_product(uuid,text,text,boolean),private.move_stock(uuid,uuid,text,bigint,text,uuid),private.stock_report(date) to authenticated;
revoke all on function public.manage_product(uuid,text,text,boolean),public.move_stock(uuid,uuid,text,bigint,text,uuid),public.stock_report(date) from public,anon;
grant execute on function public.manage_product(uuid,text,text,boolean),public.move_stock(uuid,uuid,text,bigint,text,uuid),public.stock_report(date) to authenticated;
