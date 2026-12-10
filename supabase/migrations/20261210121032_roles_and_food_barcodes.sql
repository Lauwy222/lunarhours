-- Platform role changes: live admin + MFA; no direct role grants to clients.
create table public.profile_role_audit (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id),
 actor_id uuid not null references public.profiles(id),
 old_role text not null, new_role text not null,
 created_at timestamptz not null default now()
);
create index profile_role_audit_created on public.profile_role_audit(created_at);
create index profile_role_audit_user on public.profile_role_audit(user_id);
create index profile_role_audit_actor on public.profile_role_audit(actor_id);
alter table public.profile_role_audit enable row level security;
revoke all on public.profile_role_audit from public, anon, authenticated;
grant select on public.profile_role_audit to authenticated;
create policy role_audit_read on public.profile_role_audit for select to authenticated
 using ((select private.is_admin()));

create function private.change_member_role(p_user uuid, p_role text, p_expected_role text)
returns public.profiles language plpgsql security definer set search_path = '' as $$
declare target public.profiles;
begin
 -- Serialize role changes and re-check the actor after waiting for the lock.
 perform pg_advisory_xact_lock(726495021);
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() then raise exception 'own_role_locked' using errcode='23514'; end if;
 if p_role is null or p_role not in ('member','admin') then raise exception 'invalid_role' using errcode='23514'; end if;
 select * into target from public.profiles where id=p_user for update;
 if not found then raise exception 'profile_not_found' using errcode='23514'; end if;
 if target.role is distinct from p_expected_role then raise exception 'role_changed' using errcode='40001'; end if;
 if not target.is_active then raise exception 'inactive_target' using errcode='23514'; end if;
 if target.role=p_role then return target; end if;
 if target.role='admin' and not exists(select 1 from public.profiles where is_active and role='admin' and id<>p_user) then
  raise exception 'last_admin' using errcode='23514';
 end if;
 insert into public.profile_role_audit(user_id,actor_id,old_role,new_role)
 values(p_user,auth.uid(),target.role,p_role);
 update public.profiles set role=p_role where id=p_user returning * into target;
 return target;
end $$;
create function public.change_member_role(p_user uuid, p_role text, p_expected_role text)
returns public.profiles language sql set search_path = '' as $$
 select private.change_member_role(p_user,p_role,p_expected_role);
$$;
revoke all on function private.change_member_role(uuid,text,text),public.change_member_role(uuid,text,text) from public,anon,authenticated;
grant execute on function private.change_member_role(uuid,text,text),public.change_member_role(uuid,text,text) to authenticated;

-- EAN/UPC are stored as canonical 14-digit GTINs, including check digit.
create function private.valid_gtin(code text) returns boolean language plpgsql immutable strict set search_path = '' as $$
declare total integer:=0; i integer;
begin
 if code !~ '^[0-9]{14}$' or code='00000000000000' then return false; end if;
 for i in 1..14 loop total:=total+substring(code,i,1)::integer * case when i%2=1 then 3 else 1 end; end loop;
 return total%10=0;
end $$;
revoke all on function private.valid_gtin(text) from public,anon;
grant execute on function private.valid_gtin(text) to authenticated;
alter table public.stock_products
 add column barcode text check (barcode is null or private.valid_gtin(barcode)),
 add column category text not null default 'other' check(category in ('water','soft_drink','energy_drink','coffee_tea','drink','snack','food','other')),
 add column catalog_source text check(catalog_source is null or catalog_source='openfoodfacts');
create unique index stock_product_barcode on public.stock_products(barcode) where barcode is not null;

create function private.save_stock_product(p_id uuid,p_name text,p_unit text,p_active boolean,p_barcode text,p_category text,p_source text)
returns public.stock_products language plpgsql security definer set search_path = '' as $$
declare result public.stock_products; code text;
begin
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 code:=nullif(regexp_replace(coalesce(p_barcode,''),'[[:space:]-]','','g'),'');
 if code is not null then
  if length(code) not in (8,12,13,14) or code !~ '^[0-9]+$' then raise exception 'invalid_barcode' using errcode='23514'; end if;
  code:=lpad(code,14,'0');
  if not private.valid_gtin(code) then raise exception 'invalid_barcode' using errcode='23514'; end if;
 end if;
 result:=private.manage_product(p_id,p_name,p_unit,p_active);
 update public.stock_products set barcode=code,category=p_category,catalog_source=p_source where id=result.id returning * into result;
 return result;
end $$;
create function public.save_stock_product(p_id uuid,p_name text,p_unit text,p_active boolean,p_barcode text,p_category text,p_source text)
returns public.stock_products language sql set search_path = '' as $$
 select private.save_stock_product(p_id,p_name,p_unit,p_active,p_barcode,p_category,p_source);
$$;
revoke all on function private.save_stock_product(uuid,text,text,boolean,text,text,text),public.save_stock_product(uuid,text,text,boolean,text,text,text) from public,anon,authenticated;
grant execute on function private.save_stock_product(uuid,text,text,boolean,text,text,text),public.save_stock_product(uuid,text,text,boolean,text,text,text) to authenticated;

-- Private avatars; only the owner can upload/delete, admins may read for team UI.
alter table public.profiles add column avatar_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('profile-photos','profile-photos',false,2097152,array['image/jpeg','image/png','image/webp']);
create policy profile_photo_insert on storage.objects for insert to authenticated
 with check (bucket_id='profile-photos' and (select private.active_user()) and (storage.foldername(name))[1]=(select auth.uid())::text
 and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
create policy profile_photo_read on storage.objects for select to authenticated
 using(bucket_id='profile-photos' and (select private.active_user()) and ((storage.foldername(name))[1]=(select auth.uid())::text or (select private.is_admin())));
create policy profile_photo_delete on storage.objects for delete to authenticated
 using(bucket_id='profile-photos' and (select private.active_user()) and (storage.foldername(name))[1]=(select auth.uid())::text);
create function private.update_my_profile(p_name text,p_avatar text)
returns public.profiles language plpgsql security definer set search_path = '' as $$
declare result public.profiles;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_name is null or length(btrim(p_name,E' \t\r\n')) not between 1 and 120 then raise exception 'invalid_name' using errcode='23514'; end if;
 if p_avatar is not null and (split_part(p_avatar,'/',1)<>auth.uid()::text or not exists(
  select 1 from storage.objects where bucket_id='profile-photos' and name=p_avatar
 )) then raise exception 'invalid_avatar' using errcode='23514'; end if;
 update public.profiles set display_name=btrim(p_name,E' \t\r\n'),avatar_path=p_avatar where id=auth.uid() returning * into result;
 return result;
end $$;
create function public.update_my_profile(p_name text,p_avatar text)
returns public.profiles language sql set search_path = '' as $$ select private.update_my_profile(p_name,p_avatar); $$;
revoke all on function private.update_my_profile(text,text),public.update_my_profile(text,text) from public,anon,authenticated;
grant execute on function private.update_my_profile(text,text),public.update_my_profile(text,text) to authenticated;
