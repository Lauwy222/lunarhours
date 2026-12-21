-- No account mutation primitive is exposed. Previously issued grants were MFA admin reads.
alter table private.mcp_access
 add column can_write boolean not null default false,
 add column granted_role text not null default 'admin',
 add column granted_aal text not null default 'aal2';
alter table private.mcp_access alter column granted_role drop default,alter column granted_aal drop default;
drop trigger disable_mcp on public.profiles;
create trigger disable_mcp after update of role,is_active on public.profiles
 for each row when (new.role is distinct from old.role or not new.is_active) execute function private.mcp_disable();

create or replace function private.mcp_account(act text) returns jsonb language plpgsql security definer set search_path='' as $$
declare secret text; actor_role text; level_at_issue text:=auth.jwt()->>'aal';
begin
 select role into actor_role from public.profiles where id=auth.uid() and is_active for update;
 if not found or private.active_user() is not true or actor_role not in ('member','admin') then
   raise exception 'access_denied' using errcode='42501';
 end if;
 if act in ('issue','issue_write') then
   if coalesce(level_at_issue,'') not in ('aal1','aal2') then raise exception 'access_denied' using errcode='42501'; end if;
   delete from private.mcp_access where expires<=now() or actor=auth.uid();
   secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into private.mcp_access(proof_hash,actor,can_write,granted_role,granted_aal)
   values(private.fingerprint(secret),auth.uid(),act='issue_write',actor_role,level_at_issue);
   return jsonb_build_object('token',secret,'actor',auth.uid());
 elsif act='revoke' then
   delete from private.mcp_access where actor=auth.uid();
   return 'true';
 elsif act='status' then
   return (select jsonb_build_object('expires',max(expires),'can_write',coalesce(bool_or(can_write),false))
     from private.mcp_access where actor=auth.uid() and expires>now());
 end if;
 raise exception 'invalid_action';
end $$;

-- Only the checked dispatcher can invoke this function. Never pass an arbitrary action or payload through.
create function private.mcp_write(tool text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare allowed text[]; required text[]; team_ids uuid[]; eid uuid; pid uuid; rev int; pos int; delta int;
 ev private.agenda_events; w private.work_orders; kind text; result_id uuid;
begin
 case tool
   when 'beschikbaarheid_doorgeven' then
     allowed:=array['id','revisie','antwoord','van','tot'];
     required:=array['id','revisie','antwoord'];
   when 'taak_status' then
     allowed:=array['id','revisie','taaknummer','klaar'];
     required:=array['id','revisie','taaknummer','klaar'];
   when 'voorraad_boeken' then
     allowed:=array['artikel_id','soort','wijziging','verzoek_id','reden'];
     required:=array['artikel_id','soort','wijziging','verzoek_id'];
   when 'materiaal_boeken' then
     allowed:=array['id','revisie','artikel_id','soort','aantal','gereserveerd','verzoek_id'];
     required:=array['id','revisie','artikel_id','soort','aantal','gereserveerd','verzoek_id'];
   when 'shift_plannen' then
     allowed:=array['id','titel','van','tot','team'];
     required:=array['id','titel','van','tot','team'];
   when 'afspraak_status' then
     allowed:=array['id','revisie','werkorder_id','order_revisie','actie'];
     required:=array['id','revisie','werkorder_id','order_revisie','actie'];
   when 'taak_toevoegen' then
     allowed:=array['id','revisie','taak','team'];
     required:=array['id','revisie','taak'];
   when 'werkorder_wijzigen' then
     allowed:=array['id','revisie','titel','werkzaamheden','status'];
     required:=array['id','revisie'];
   else raise exception 'invalid_tool';
 end case;
 if args-allowed <> '{}'::jsonb or not (args ?& required) or jsonb_strip_nulls(args)<>args then
   raise exception 'invalid_input';
 end if;
 if tool in ('taak_toevoegen','shift_plannen','afspraak_status','werkorder_wijzigen') and private.is_admin() is not true then
   raise exception 'access_denied' using errcode='42501';
 end if;
 if args?'team' then
   -- Fail closed on ambiguous or missing display names.
   if jsonb_array_length(args->'team') not between 1 and 50 then raise exception 'invalid_team'; end if;
   select array_agg((select p.id from public.profiles p where p.is_active and lower(p.display_name)=lower(btrim(n))))
     into team_ids from jsonb_array_elements_text(args->'team') names(n);
   if array_position(team_ids,null) is not null then raise exception 'invalid_team'; end if;
 end if;
 eid:=(args->>'id')::uuid; pid:=(args->>'artikel_id')::uuid; rev:=(args->>'revisie')::int;
 result_id:=eid;
 if tool='beschikbaarheid_doorgeven' then
   select * into ev from private.agenda_events where id=eid and private.event_access(id) for update;
   if not found then raise exception 'access_denied' using errcode='42501'; end if;
   if args->>'antwoord' not in ('yes','maybe','no') or (args?'van')<>(args?'tot')
     or (args->>'antwoord'='no' and args?'van') then raise exception 'invalid_input'; end if;
   perform private.agenda_action('respond',jsonb_build_object('id',eid,'revision',rev,'status',args->>'antwoord',
     'available_from',coalesce((args->>'van')::timestamptz,ev.starts),'available_to',coalesce((args->>'tot')::timestamptz,ev.ends)));
 elsif tool='shift_plannen' then
   perform private.agenda_action('create',jsonb_build_object('id',eid,'title',btrim(args->>'titel'),'category','internal',
     'customer','','location','Werkplaats','notes','','guests',team_ids,'starts',args->>'van','ends',args->>'tot'));
 elsif tool='afspraak_status' then
   if args->>'actie' not in ('afronden','heropenen') then raise exception 'invalid_input'; end if;
   perform private.agenda_action(case args->>'actie' when 'afronden' then 'finish' else 'reopen' end,
     jsonb_build_object('id',eid,'revision',rev,'work_order_id',args->>'werkorder_id','order_revision',args->>'order_revisie'));
 elsif tool='taak_status' then
   pos:=(args->>'taaknummer')::int-1;
   if private.order_access(eid) is not true then raise exception 'access_denied' using errcode='42501'; end if;
   select * into w from private.work_orders where id=eid for update;
   if not found or w.revision is distinct from rev then raise exception 'stale_order'; end if;
   if jsonb_typeof(args->'klaar')<>'boolean' or pos<0 or pos>=jsonb_array_length(w.tasks) then raise exception 'invalid_task'; end if;
   if w.tasks->pos->'done'=args->'klaar' then raise exception 'stale_order'; end if;
   perform private.orders('toggle',jsonb_build_object('id',eid,'revision',rev,'index',pos));
 elsif tool='taak_toevoegen' then
   perform private.orders('task',jsonb_build_object('id',eid,'revision',rev,'label',args->>'taak','assignees',coalesce(team_ids,'{}')));
 elsif tool='werkorder_wijzigen' then
   if not (args ?| array['titel','werkzaamheden','status']) or args->>'status' not in ('draft','planned','working','waiting')
     then raise exception 'invalid_input'; end if;
   select * into w from private.work_orders where id=eid for update;
   if not found or w.revision is distinct from rev or w.status in ('cancelled','done') then raise exception 'stale_order'; end if;
   perform private.orders('update',to_jsonb(w)||jsonb_build_object('title',coalesce(args->>'titel',w.title),
     'scope',coalesce(args->>'werkzaamheden',w.scope),'status',coalesce(args->>'status',w.status)));
 elsif tool='materiaal_boeken' then
   kind:=case args->>'soort' when 'reserveren' then 'reserve' when 'verbruik' then 'consume' end;
   perform private.workshop(kind,jsonb_build_object('event_id',eid,'revision',rev,'product_id',pid,
     'request_id',args->>'verzoek_id','quantity',args->>'aantal','expected',args->>'gereserveerd'));
 elsif tool='voorraad_boeken' then
   kind:=case args->>'soort' when 'aanvullen' then 'add' when 'verbruik' then 'consume' when 'correctie' then 'adjust' end;
   delta:=(args->>'wijziging')::int;
   if kind='adjust' and private.is_admin() is not true then raise exception 'access_denied' using errcode='42501'; end if;
   if not exists(select from public.stock_products where id=pid and is_active and private.garage_category(category))
     then raise exception 'invalid_product'; end if;
   perform private.move_stock((args->>'verzoek_id')::uuid,pid,kind,delta,args->>'reden',null);
   result_id:=pid;
 end if;
 return jsonb_build_object('opgeslagen',true,'actie',tool,'id',result_id);
end $$;
revoke all on function private.mcp_write(text,jsonb) from public,anon,authenticated,service_role;

-- Read only visible records, returning a fixed projection.
create function private.mcp_read(tool text,args jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare from_day date; to_day date; term text; page int; rows_out jsonb;
begin
 term:=lower(btrim(coalesce(args->>'zoek','')));
 page:=coalesce((args->>'pagina')::int,1);
 if length(term)>100 or page not between 1 and 1000 then raise exception 'invalid_filter'; end if;
 if tool='agenda' then
   from_day:=coalesce((args->>'van')::date,(now() at time zone 'Europe/Amsterdam')::date);
   to_day:=coalesce((args->>'tot')::date,from_day+6);
   if to_day<from_day or to_day>from_day+30 then raise exception 'invalid_filter'; end if;
   select coalesce(jsonb_agg(t),'[]') into rows_out from (
     select e.id,e.revision as revisie,e.work_order_id as werkorder_id,w.revision as order_revisie,
       (select g.status from private.agenda_guests g where g.event_id=e.id and g.user_id=auth.uid()) as mijn_antwoord,
       coalesce((select jsonb_agg(jsonb_build_object('artikel_id',h.product_id,'artikel',s.name,'aantal',h.quantity))
         from private.event_holds h join public.stock_products s on s.id=h.product_id where h.event_id=e.id),'[]') as reserveringen,
       e.title as titel,e.day_task as dagtaak,w.number as werkorder,
       e.starts at time zone 'Europe/Amsterdam' as starttijd,e.ends at time zone 'Europe/Amsterdam' as eindtijd,
       (e.day_finished or coalesce(w.status='done',false)) as afgerond,
       coalesce((select jsonb_agg(jsonb_build_object('naam',p.display_name,
          'van',coalesce(g.available_from,e.starts) at time zone 'Europe/Amsterdam',
          'tot',coalesce(g.available_to,e.ends) at time zone 'Europe/Amsterdam') order by p.display_name)
        from private.agenda_guests g join public.profiles p on p.id=g.user_id
         where g.event_id=e.id and g.status='yes' and p.is_active),'[]') as aanwezig
     from private.agenda_events e left join private.work_orders w on w.id=e.work_order_id
     where private.event_access(e.id) and not e.cancelled and e.starts<((to_day+1)::timestamp at time zone 'Europe/Amsterdam')
       and e.ends>(from_day::timestamp at time zone 'Europe/Amsterdam')
       and strpos(lower(concat_ws(' ',e.title,e.day_task,w.number)),term)>0
     order by e.starts,e.id limit 51 offset ((page-1)*50)
   ) t;
 elsif tool='werkorders' then
   select coalesce(jsonb_agg(t),'[]') into rows_out from (
     select w.id,w.revision as revisie,w.number as nummer,w.title as titel,w.status,w.due as deadline,p.display_name as verantwoordelijke,
       concat_ws(' ',v.make,v.model) as voertuig,w.planned_minutes as geplande_minuten,
       coalesce((select jsonb_agg(jsonb_build_object('taaknummer',pos,'taak',x->>'label','klaar',x->'done','team',x->>'person','deadline',x->>'due') order by pos)
         from jsonb_array_elements(w.tasks) with ordinality as tasks(x,pos)),'[]') as taken
     from private.work_orders w join public.profiles p on p.id=w.owner_id left join private.vehicles v on v.id=w.vehicle_id
     where private.order_access(w.id) and strpos(lower(concat_ws(' ',w.number,w.title,v.make,v.model)),term)>0
       and (args->>'status' is null or w.status=args->>'status')
     order by w.updated desc,w.id limit 51 offset ((page-1)*50)
   ) t;
 elsif tool='voorraad' then
   select coalesce(jsonb_agg(t),'[]') into rows_out from (
     select s.id as artikel_id,s.name as artikel,s.category as categorie,s.unit as eenheid,s.stock_quantity as op_voorraad,
       h.quantity as gereserveerd,s.stock_quantity-h.quantity as vrij
     from public.stock_products s cross join lateral
       (select coalesce(sum(b.quantity),0) as quantity from private.event_holds b where b.product_id=s.id) h
     where s.is_active and private.garage_category(s.category) and strpos(lower(concat_ws(' ',s.name,s.category,s.barcode)),term)>0
     order by s.name,s.id limit 51 offset ((page-1)*50)
   ) t;
 else raise exception 'invalid_tool'; end if;
 return jsonb_build_object('tijdzone','Europe/Amsterdam','pagina',page,'meer',jsonb_array_length(rows_out)>50,
   'resultaten',case when jsonb_array_length(rows_out)>50 then rows_out-50 else rows_out end);
end $$;
revoke all on function private.mcp_read(text,jsonb) from public,anon,authenticated,service_role;

-- The service supplies only the opaque grant. Restore PostgREST context on success.
-- On error PostgreSQL rolls back the transaction-local setting with the statement.
create or replace function private.mcp_query(proof text,tool text,args jsonb) returns jsonb
language plpgsql volatile security definer set search_path=''
as $$
declare access_row private.mcp_access; result jsonb;
 original_claims text:=current_setting('request.jwt.claims',true);
begin
 select x.* into access_row from private.mcp_access x join public.profiles p on p.id=x.actor
   join auth.users u on u.id=p.id where x.proof_hash=private.fingerprint(proof) and x.expires>now()
   and p.role::text=x.granted_role and p.is_active and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
   for share of p,x;
 if not found then raise exception 'invalid_grant' using errcode='42501'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',access_row.actor,
   'role','authenticated','aal',access_row.granted_aal)::text,true);
 if auth.uid() is distinct from access_row.actor or private.active_user() is not true then raise exception 'invalid_grant' using errcode='42501'; end if;
 if jsonb_typeof(args) is distinct from 'object' or tool is null then raise exception 'invalid_input'; end if;
 if tool in ('agenda','werkorders','voorraad') then
   result:=private.mcp_read(tool,args);
 elsif access_row.can_write then
   result:=private.mcp_write(tool,args);
 else raise exception 'access_denied' using errcode='42501'; end if;
 perform set_config('request.jwt.claims',coalesce(original_claims,''),true);
 return result;
end $$;
alter function public.mcp_query(text,text,jsonb) volatile;

insert into private.platform_updates(version,github_pr,title,changes) values ('2026-12-21.3',49,'Lunar Hours bedienen vanuit ChatGPT',array[
 'Bij Mijn profiel vind je onder ChatGPT de koppeling voor agenda, werkorders en garagevoorraad. Koppel opnieuw en kies alleen lezen of ook schrijven.',
 'Als teamlid kun je je beschikbaarheid doorgeven, toegestane taken afvinken of heropenen en materialen bijboeken of verbruiken.',
 'Beheerders kunnen ook interne shifts plannen, klantafspraken afronden of heropenen, werkorders aanpassen, taken verdelen, materialen reserveren en voorraad corrigeren.',
 'Je eigen rechten blijven gelden. ChatGPT kan geen accounts, rollen of inloggegevens wijzigen. Je kunt toegang op elk moment intrekken in Mijn profiel.'
]);
