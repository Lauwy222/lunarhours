begin;
do $$ begin
 if exists(select 1 from public.profiles) then
  raise exception 'Use a fresh disposable database: existing profiles found';
 end if;
 if not has_table_privilege('service_role','public.profiles','SELECT')
 or not has_column_privilege('service_role','public.profiles','is_active','UPDATE')
 or has_column_privilege('service_role','public.profiles','role','UPDATE') then
  raise exception 'account service grants do not match least privilege';
 end if;
end $$;
-- Synthetic identities only, rolled back at end. These tests use PostgreSQL roles
-- and simulated JWT claims; real Auth/JWT tests are a separate production gate.
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
update public.profiles set is_active=true;
update public.profiles set role='admin' where id='00000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","aal":"aal1","role":"authenticated"}',true);
insert into public.time_entries(user_id,started_at,ended_at,description,category)
values('00000000-0000-4000-8000-000000000001','2026-11-30 22:00Z','2026-11-30 23:00Z','Middernacht','customer');
insert into public.time_entries(user_id,started_at,ended_at,description,category)
values('00000000-0000-4000-8000-000000000001','2026-11-30 21:00Z','2026-11-30 22:00Z','Aansluitend','internal');
do $$ begin
 if (select count(*) from public.profiles)<>1 then raise exception 'profile leak'; end if;
 if (select sum(extract(epoch from ended_at-started_at)/60) from public.time_entries)<>120 then raise exception 'minutes'; end if;
 begin
  insert into public.time_entries(user_id,started_at,ended_at,description,category)
  values('00000000-0000-4000-8000-000000000001','2026-11-30 21:30Z','2026-11-30 22:30Z','Overlap','internal');
  raise exception 'overlap accepted';
 exception when exclusion_violation then null; end;
 begin
  insert into public.time_entries(user_id,started_at,ended_at,description,category)
  values('00000000-0000-4000-8000-000000000002','2026-11-30 21:00Z','2026-11-30 22:00Z','Other','internal');
  raise exception 'owner spoof allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.profiles set role='admin';
  raise exception 'role escalation';
 exception when insufficient_privilege then null; end;
 begin
  update public.time_entries set user_id='00000000-0000-4000-8000-000000000002';
  raise exception 'owner change';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.time_entries(user_id,started_at,ended_at,description,category)
  values('00000000-0000-4000-8000-000000000001','2026-11-29 22:00Z','2026-11-30 01:00Z','Overnight','internal');
  raise exception 'overnight allowed';
 exception when check_violation then null; end;
 begin
  insert into public.time_entries(user_id,started_at,ended_at,description,category)
  values('00000000-0000-4000-8000-000000000001',date_trunc('minute',now())+interval '1 day',date_trunc('minute',now())+interval '2 days','Future','internal');
  raise exception 'future allowed';
 exception when check_violation then null; end;
 begin
  insert into public.time_entries(user_id,started_at,ended_at,description,category,customer_reference)
  values('00000000-0000-4000-8000-000000000001','2026-11-28 21:00Z','2026-11-28 22:00Z','Private','private','not allowed');
  raise exception 'reference allowed';
 exception when check_violation then null; end;
 begin
  insert into public.time_entries(user_id,started_at,ended_at,description,category)
  values('00000000-0000-4000-8000-000000000001','2026-11-27 21:00Z','2026-11-27 22:00Z',E'\t\n ','internal');
  raise exception 'whitespace description allowed';
 exception when check_violation then null; end;
 if exists(select 1 from public.time_entry_audit) then raise exception 'audit leaked'; end if;
 if exists(select 1 from public.monthly_weights) then raise exception 'weights leaked'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","aal":"aal1","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.time_entries) then raise exception 'member data leak'; end if;
 delete from public.time_entries;
 if found then raise exception 'deleted other member'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","aal":"aal1","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.time_entries) then raise exception 'admin bypass mfa'; end if;
 if (select count(*) from public.profiles)<>1 then raise exception 'admin profile before mfa'; end if;
 begin
  perform public.manage_product(null,'Cola','blikje',true);
  raise exception 'product without mfa';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","aal":"aal2","role":"authenticated"}',true);
do $$ declare p public.stock_products; m public.stock_movements; begin
 if (select count(*) from public.time_entries)<>2 then raise exception 'admin visibility'; end if;
 if (select count(*) from public.time_entry_audit)<>2 then raise exception 'missing audit'; end if;
 update public.time_entries set description='Corrected';
 delete from public.time_entries where description='Corrected';
 if (select count(*) from public.time_entry_audit)<>6 then raise exception 'update delete audit'; end if;
 insert into public.monthly_weights(month,customer_weight,internal_weight,private_weight,pool_cents) values('2026-11-01',100,50,0,10000);
 update public.monthly_weights set internal_weight=40 where month='2026-11-01';
 if (select count(*) from public.monthly_weights_audit)<>2 then raise exception 'weights audit'; end if;
 p:=public.manage_product(null,'Cola','blikje',true);
 m:=public.move_stock('00000000-0000-4000-8000-000000000010',p.id,'adjust',12,'Beginvoorraad');
 perform public.move_stock('00000000-0000-4000-8000-000000000011',p.id,'consume',-2);
 perform public.move_stock('00000000-0000-4000-8000-000000000012',p.id,'add',6);
 perform public.move_stock('00000000-0000-4000-8000-000000000012',p.id,'add',6);
 if (select stock_quantity from public.stock_products where id=p.id)<>16 then raise exception 'stock retry'; end if;
 begin
  perform public.move_stock('00000000-0000-4000-8000-000000000012',p.id,'add',5);
  raise exception 'id conflict';
 exception when unique_violation then null; end;
 begin
  perform public.move_stock(gen_random_uuid(),p.id,'consume',-17);
  raise exception 'negative stock';
 exception when check_violation then null; end;
 begin
  perform public.manage_product(p.id,'Cola','tray',true);
  raise exception 'unit editable';
 exception when check_violation then null; end;
 perform public.move_stock('00000000-0000-4000-8000-000000000013',p.id,'reverse',2,'Fout verbruik','00000000-0000-4000-8000-000000000011');
 begin
  perform public.move_stock(gen_random_uuid(),p.id,'reverse',2,'Dubbel','00000000-0000-4000-8000-000000000011');
  raise exception 'double reversal';
 exception when unique_violation then null; end;
 if (select stock_quantity from public.stock_products where id=p.id)<>(select sum(delta) from public.stock_movements where product_id=p.id) then raise exception 'stock invariant'; end if;
 if (select consumed from public.stock_report(date_trunc('month',now() at time zone 'Europe/Amsterdam')::date) where product_id=p.id)<>0 then raise exception 'report reversal'; end if;
 begin
  update public.stock_products set stock_quantity=999;
  raise exception 'direct stock write';
 exception when insufficient_privilege then null; end;
 begin
  delete from public.stock_movements;
  raise exception 'mutable movement';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Arrange historical fixture timestamps ONLY as postgres inside this rollback.
-- A later admin reversal must correct the original inactive member/month.
update public.stock_movements
set created_at='2020-11-15 12:00Z',actor_id='00000000-0000-4000-8000-000000000001'
where id in ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000012');
update public.stock_movements set created_at='2020-12-15 12:00Z'
where id='00000000-0000-4000-8000-000000000013';
update public.profiles set is_active=false where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 if (select count(*) from public.stock_report('2020-11-01'))<>1 then raise exception 'historical report row missing'; end if;
 if (select consumed from public.stock_report('2020-11-01')) is distinct from 0::bigint
 or (select added from public.stock_report('2020-11-01')) is distinct from 6::bigint
 or (select user_id from public.stock_report('2020-11-01')) is distinct from '00000000-0000-4000-8000-000000000001'::uuid then
  raise exception 'later reversal must retain original month and inactive actor';
 end if;
 if exists(select 1 from public.stock_report('2020-12-01')) then raise exception 'reversal attributed to later month'; end if;
end $$;
reset role;
update public.profiles set is_active=false where id='00000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin
 if exists(select 1 from public.profiles) or exists(select 1 from public.stock_products) then raise exception 'inactive data leak'; end if;
 begin
  perform public.manage_product(null,'Other','stuk',true);
  raise exception 'inactive write';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform * from public.profiles;
  raise exception 'anon profile access';
 exception when insufficient_privilege then null; end;
 begin
  perform public.stock_report('2026-11-01');
  raise exception 'anon rpc';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: RLS, MFA, deactivation, ownership, overlap, time boundaries, audit, stock, idempotency, reversal, grants' as result;
rollback;
