-- Only the Edge Function may resolve addresses, after verifying the admin's AAL2 JWT.
create function private.team_availability(p_actor uuid, p_event uuid, p_revision int,
 p_pending boolean, p_confirm text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 e private.agenda_events;
 recipients jsonb;
 signature text;
 new_guests uuid[];
 skipped int;
begin
 if not exists (select from public.profiles where id=p_actor and role='admin' and is_active)
   or p_pending is null then raise exception 'access_denied' using errcode='42501'; end if;
 select * into e from private.agenda_events where id=p_event for update;
 if not found or e.revision is distinct from p_revision or e.cancelled or e.ends<=now()
   then raise exception 'stale_event'; end if;

 -- Never accept recipient addresses from a browser. Recompute the exact list at confirmation.
 with team as (
   select p.id,p.display_name as name,u.email,g.user_id is null as added,
     (u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) as eligible
   from public.profiles p join auth.users u on u.id=p.id
   left join private.agenda_guests g on g.user_id=p.id and g.event_id=p_event
   where p.is_active and (not p_pending or coalesce(g.status,'pending')='pending')
 )
 select coalesce(jsonb_agg(to_jsonb(t)-'eligible' order by t.name,t.id) filter(where eligible),'[]'),
   array_agg(t.id) filter(where eligible and added),count(*) filter(where not eligible)
 into recipients,new_guests,skipped from team t;

 if exists(select from private.agenda_history h where h.event_id=p_event and h.action='availability'
   and h.created>now()-interval '15 minutes' and h.snapshot->'users' ?| array(
     select r->>'id' from jsonb_array_elements(recipients) r))
 then raise exception 'recent_request'; end if;

 signature:=encode(private.fingerprint(jsonb_build_array(p_event,p_revision,p_pending,recipients)::text),'hex');
 if p_confirm is null then
   return jsonb_build_object('signature',signature,'skipped',skipped,'people',
     coalesce((select jsonb_agg(jsonb_build_object('name',r->>'name','added',r->'added'))
       from jsonb_array_elements(recipients) r),'[]'));
 end if;
 if signature is distinct from p_confirm or recipients='[]' then raise exception 'stale_event'; end if;

 if cardinality(new_guests)>0 then
   update private.agenda_events set revision=revision+1 where id=p_event returning * into e;
   insert into private.agenda_guests(event_id,user_id) select p_event,id from unnest(new_guests) id;
   update private.agenda_notices set seen=true where event_id=p_event and user_id=any(new_guests) and not seen;
   insert into private.agenda_notices(event_id,user_id,kind,revision)
     select p_event,id,'invite',e.revision from unnest(new_guests) id;
 end if;
 insert into private.agenda_history(actor,event_id,action,snapshot)
 values(p_actor,p_event,'availability',jsonb_build_object('revision',e.revision,
   'users',(select jsonb_agg(r->'id') from jsonb_array_elements(recipients) r)));
 return jsonb_build_object('id',p_event,'starts',e.starts,'ends',e.ends,'people',recipients);
end $$;

create function public.team_availability(p_actor uuid,p_event uuid,p_revision int,p_pending boolean,p_confirm text)
returns jsonb language sql security invoker set search_path='' as $$
 select private.team_availability(p_actor,p_event,p_revision,p_pending,p_confirm);
$$;
revoke all on function private.team_availability(uuid,uuid,int,boolean,text),
 public.team_availability(uuid,uuid,int,boolean,text) from public,anon,authenticated;
grant execute on function private.team_availability(uuid,uuid,int,boolean,text),
 public.team_availability(uuid,uuid,int,boolean,text) to service_role;
