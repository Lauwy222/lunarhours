-- The production asset contains only version IDs. Team copy, recipients and dispatch proofs stay private.
create table private.platform_updates (
 version text primary key check(version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9]+$'),
 title text not null check(length(btrim(title)) between 1 and 110 and title !~ '[\r\n]'),
 changes text[] not null check(cardinality(changes) between 1 and 25),
 created timestamptz not null default now(), published timestamptz,
 proof_hash bytea, expires timestamptz
);
create table private.update_mail (
 id uuid primary key default gen_random_uuid(),
 version text references private.platform_updates not null,
 member uuid not null references public.profiles,
 state text not null default 'queued' check(state in ('queued','sending','sent','uncertain','skipped','failed')),
 attempted timestamptz, attempts int not null default 0,
 unique(version,member)
);
alter table private.platform_updates enable row level security;
alter table private.update_mail enable row level security;
revoke all on private.platform_updates,private.update_mail from public,anon,authenticated,service_role;

create function private.platform_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if private.active_user() is not true then raise exception 'access_denied' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('version',r.version,'title',r.title,
   'changes',r.changes,'published',r.published) ||
   case when private.is_admin() then jsonb_build_object('mail',
    (select jsonb_build_object('sent',count(*) filter(where state='sent'),'total',count(*),
      'issues',count(*) filter(where state in ('uncertain','failed','skipped') or
        (state='sending' and attempted<now()-interval '2 minutes')))
     from private.update_mail m where m.version=r.version))
   else '{}'::jsonb end order by r.published desc,r.version desc)
   from private.platform_updates r where r.published is not null),'[]');
end $$;
create function public.platform_feed() returns jsonb language sql stable security invoker set search_path='' as $$
 select private.platform_feed();
$$;
revoke all on function private.platform_feed(),public.platform_feed() from public,anon,authenticated,service_role;
grant execute on function private.platform_feed(),public.platform_feed() to authenticated;

create function private.dispatch_updates() returns void language plpgsql set search_path='' as $$
declare url text; r record; proof text;
begin
 select endpoint into url from private.mail_config where singleton;
 if url is null then return; end if;
 for r in select u.version from private.platform_updates u
   where (u.published is null or exists(select from private.update_mail m where m.version=u.version and m.state='queued'))
     and (u.expires is null or u.expires<now())
   order by u.created limit 4 for update of u skip locked
 loop
   proof:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   update private.platform_updates set proof_hash=private.fingerprint(proof),expires=now()+interval '100 seconds'
     where version=r.version;
   perform net.http_post(url:=url,body:=jsonb_build_object('updateProof',proof),timeout_milliseconds:=100000);
 end loop;
end $$;
revoke all on function private.dispatch_updates() from public,anon,authenticated,service_role;

create function private.update_worker(act text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.platform_updates; m private.update_mail; recipient text;
begin
 select * into r from private.platform_updates where proof_hash=private.fingerprint(d->>'proof') and expires>now() for update;
 if not found then raise exception 'access_denied' using errcode='42501'; end if;
 if act='pending' then
   return jsonb_build_object('version',r.version,'published',r.published is not null);
 elsif act='publish' and d->>'version'=r.version then
   if r.published is null then
     update private.platform_updates set published=now() where version=r.version;
     insert into private.update_mail(version,member)
     select r.version,p.id from public.profiles p join auth.users u on u.id=p.id
     where p.is_active and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
       and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
     on conflict do nothing;
   end if;
   return 'true';
 elsif act='claim' and r.published is not null then
   loop
     select * into m from private.update_mail where version=r.version and state='queued'
       order by attempts,id limit 1 for update skip locked;
     if not found then return 'null'; end if;
     select btrim(u.email) into recipient from public.profiles p join auth.users u on u.id=p.id
       where p.id=m.member and p.is_active and u.email_confirmed_at is not null and u.deleted_at is null
       and (u.banned_until is null or u.banned_until<=now());
     if nullif(recipient,'') is null then
       update private.update_mail set state='skipped' where id=m.id;
       continue;
     end if;
     update private.update_mail set state='sending',attempted=now(),attempts=attempts+1 where id=m.id;
     return jsonb_build_object('id',m.id,'email',recipient,'title',r.title,'changes',r.changes,'version',r.version);
   end loop;
 elsif act='finish' then
   update private.update_mail set state=case when d->>'state'='sent' then 'sent'
     when d->>'state'='retry' then case when attempts<3 then 'queued' else 'failed' end
     else 'uncertain' end
   where version=r.version and id=(d->>'id')::uuid and state='sending';
   return to_jsonb(found);
 end if;
 raise exception 'invalid_action';
end $$;
create function public.update_worker(act text,d jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.update_worker(act,d); $$;
revoke all on function private.update_worker(text,jsonb),public.update_worker(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.update_worker(text,jsonb),public.update_worker(text,jsonb) to service_role;
select cron.schedule('team-platform-updates','* * * * *','select private.dispatch_updates()');

insert into private.platform_updates(version,title,changes) values
('2026-12-21.1','Samen werken aan een meerdaagse klus',array[
 'In de agenda zie je direct welke collega’s zich hebben aangemeld en hoe laat ze er zijn.',
 'Een werkorder kan meerdere werkdagen hebben. Geef per dag je beschikbaarheid door. De klant ziet in de mail één periode van brengen tot ophalen.',
 'Bij Werkorders kun je samen aan één taak werken. Zodra iemand die afvinkt, is hij voor iedereen klaar. Kijk bij Mijn taken wat aan jou is toegewezen.',
 'Beheerders kunnen onder Checklist meerdere collega’s aanvinken en via Taaksjablonen een sterrenhemel of een eigen stappenplan toevoegen.',
 'Beheerders kunnen een gestarte werkdag afronden. Op de laatste dag sluit Afspraak afronden ook de werkorder. Heropenen kan op dezelfde plek.',
 'Bij Klantmails staan de verzendstatus en mailgeschiedenis. Beheerders kunnen vóór de afspraak opnieuw mailen. De testknop en voorbeelden zijn verwijderd.',
 'Onder Updates vind je voortaan de wijzigingen per versie. Je krijgt ook een mail zodra een update live staat.',
 'Beheerders kunnen ChatGPT na eigen toestemming de planning, werkorders en voorraad laten opvragen. De koppeling werkt alleen voor lezen en is via Mijn profiel in te trekken.'
]);

-- Delegated reads have their own expiring credential. A Supabase session is never an MCP token.
create table private.mcp_access (
 proof_hash bytea primary key,
 actor uuid not null references public.profiles,
 expires timestamptz not null default now()+interval '30 days'
);
alter table private.mcp_access enable row level security;
revoke all on private.mcp_access from public,anon,authenticated,service_role;

create function private.mcp_account(act text) returns jsonb language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 if private.is_admin() is not true then raise exception 'access_denied' using errcode='42501'; end if;
 if act='issue' then
   delete from private.mcp_access where expires<=now() or actor=auth.uid();
   secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into private.mcp_access(proof_hash,actor) values(private.fingerprint(secret),auth.uid());
   return jsonb_build_object('token',secret,'actor',auth.uid());
 elsif act='revoke' then
   delete from private.mcp_access where actor=auth.uid();
   return 'true';
 elsif act='status' then
   return jsonb_build_object('expires',(select max(expires) from private.mcp_access where actor=auth.uid() and expires>now()));
 end if;
 raise exception 'invalid_action';
end $$;
create function public.mcp_account(act text) returns jsonb language sql security invoker set search_path='' as $$
 select private.mcp_account(act);
$$;
revoke all on function private.mcp_account(text),public.mcp_account(text) from public,anon,authenticated,service_role;
grant execute on function private.mcp_account(text),public.mcp_account(text) to authenticated;

create function private.mcp_disable() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from private.mcp_access where actor=new.id;
 return new;
end $$;
revoke all on function private.mcp_disable() from public,anon,authenticated,service_role;
create trigger disable_mcp after update of role,is_active on public.profiles
 for each row when (new.role<>'admin' or not new.is_active) execute function private.mcp_disable();

create function private.mcp_query(proof text,tool text,args jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare from_day date; to_day date; term text:=lower(btrim(coalesce(args->>'zoek','')));
 page int:=coalesce((args->>'pagina')::int,1); rows_out jsonb;
begin
 if not exists(select from private.mcp_access x join public.profiles p on p.id=x.actor
   join auth.users u on u.id=p.id where x.proof_hash=private.fingerprint(proof) and x.expires>now()
   and p.role='admin' and p.is_active and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
   then raise exception 'access_denied' using errcode='42501'; end if;
 if length(term)>100 or page not between 1 and 1000 then raise exception 'invalid_filter'; end if;
 if tool='agenda' then
   from_day:=coalesce((args->>'van')::date,(now() at time zone 'Europe/Amsterdam')::date);
   to_day:=coalesce((args->>'tot')::date,from_day+6);
   if to_day<from_day or to_day>from_day+30 then raise exception 'invalid_filter'; end if;
   select coalesce(jsonb_agg(t),'[]') into rows_out from (
     select e.title as titel,e.day_task as dagtaak,w.number as werkorder,
       e.starts at time zone 'Europe/Amsterdam' as starttijd,e.ends at time zone 'Europe/Amsterdam' as eindtijd,
       (e.day_finished or coalesce(w.status='done',false)) as afgerond,
       coalesce((select jsonb_agg(jsonb_build_object('naam',p.display_name,
          'van',coalesce(g.available_from,e.starts) at time zone 'Europe/Amsterdam',
          'tot',coalesce(g.available_to,e.ends) at time zone 'Europe/Amsterdam') order by p.display_name)
        from private.agenda_guests g join public.profiles p on p.id=g.user_id
         where g.event_id=e.id and g.status='yes' and p.is_active),'[]') as aanwezig
     from private.agenda_events e left join private.work_orders w on w.id=e.work_order_id
     where not e.cancelled and e.starts<((to_day+1)::timestamp at time zone 'Europe/Amsterdam')
       and e.ends>(from_day::timestamp at time zone 'Europe/Amsterdam')
       and strpos(lower(concat_ws(' ',e.title,e.day_task,w.number)),term)>0
     order by e.starts,e.id limit 51 offset ((page-1)*50)
   ) t;
 elsif tool='werkorders' then
   select coalesce(jsonb_agg(t),'[]') into rows_out from (
     select w.number as nummer,w.title as titel,w.status,w.due as deadline,p.display_name as verantwoordelijke,
       concat_ws(' ',v.make,v.model) as voertuig,w.planned_minutes as geplande_minuten,
       coalesce((select jsonb_agg(jsonb_build_object('taak',x->>'label','klaar',x->'done','team',x->>'person','deadline',x->>'due'))
         from jsonb_array_elements(w.tasks) x),'[]') as taken
     from private.work_orders w join public.profiles p on p.id=w.owner_id left join private.vehicles v on v.id=w.vehicle_id
     where strpos(lower(concat_ws(' ',w.number,w.title,v.make,v.model)),term)>0
       and (args->>'status' is null or w.status=args->>'status')
     order by w.updated desc,w.id limit 51 offset ((page-1)*50)
   ) t;
 elsif tool='voorraad' then
   select coalesce(jsonb_agg(t),'[]') into rows_out from (
     select s.name as artikel,s.category as categorie,s.unit as eenheid,s.stock_quantity as op_voorraad,
       h.quantity as gereserveerd,s.stock_quantity-h.quantity as vrij
     from public.stock_products s cross join lateral
       (select coalesce(sum(b.quantity),0) as quantity from private.event_holds b where b.product_id=s.id) h
     where s.is_active and strpos(lower(concat_ws(' ',s.name,s.category,s.barcode)),term)>0
     order by s.name,s.id limit 51 offset ((page-1)*50)
   ) t;
 else raise exception 'invalid_tool'; end if;
 return jsonb_build_object('tijdzone','Europe/Amsterdam','pagina',page,'meer',jsonb_array_length(rows_out)>50,
   'resultaten',case when jsonb_array_length(rows_out)>50 then rows_out-50 else rows_out end);
end $$;
create function public.mcp_query(proof text,tool text,args jsonb) returns jsonb language sql stable security invoker set search_path='' as $$
 select private.mcp_query(proof,tool,args);
$$;
revoke all on function private.mcp_query(text,text,jsonb),public.mcp_query(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.mcp_query(text,text,jsonb),public.mcp_query(text,text,jsonb) to service_role;
