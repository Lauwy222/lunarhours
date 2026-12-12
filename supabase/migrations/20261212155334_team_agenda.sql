-- Calendar data is private. All access goes through guarded RPCs.
create table private.agenda_events (
 id uuid primary key,
 title text not null check(length(btrim(title)) between 1 and 120),
 customer text not null check(length(customer)<=120),
 category text not null check(category in ('customer','internal','private')),
 location text not null check(length(location)<=160),
 notes text not null check(length(notes)<=2000),
 starts timestamptz not null, ends timestamptz not null,
 owner_id uuid references public.profiles,
 revision int not null default 1,
 cancelled boolean not null default false,
 check(category<>'customer' or btrim(customer)<>''),
 check(isfinite(starts) and isfinite(ends) and starts<ends and ends<=starts+interval '25 hours')
);
create index agenda_starts on private.agenda_events(starts);
create table private.agenda_guests (
 event_id uuid references private.agenda_events not null,
 user_id uuid references public.profiles not null,
 status text not null default 'pending' check(status in ('pending','yes','maybe','no')),
 available_from timestamptz, available_to timestamptz,
 primary key(event_id,user_id),
 check(case when status in ('yes','maybe') then
 available_from is not null and available_to is not null and available_from<available_to
 else available_from is null and available_to is null end)
);
create index agenda_guests_by_user on private.agenda_guests(user_id);
create table private.agenda_notices (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references private.agenda_events,
 user_id uuid not null references public.profiles, kind text not null, revision int not null,
 created timestamptz not null default now(), seen boolean not null default false,
 unique(event_id,user_id,revision)
);
create index agenda_inbox on private.agenda_notices(user_id,seen,created);
create table private.agenda_prefs (
 user_id uuid primary key references public.profiles, weekly boolean not null, tomorrow boolean not null
);
create table private.agenda_history (
 id bigint generated always as identity primary key, actor uuid not null,
 event_id uuid not null, action text not null, created timestamptz not null default now(),
 snapshot jsonb not null
);
alter table private.agenda_events enable row level security;
alter table private.agenda_guests enable row level security;
alter table private.agenda_notices enable row level security;
alter table private.agenda_prefs enable row level security;
alter table private.agenda_history enable row level security;
revoke all on private.agenda_events,private.agenda_guests,private.agenda_notices,
 private.agenda_prefs,private.agenda_history from public,anon,authenticated,service_role;

create function private.agenda_read(p_from timestamptz,p_until timestamptz)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_from is null or p_until is null or p_until<=p_from or p_until>p_from+interval '45 days' then
   raise exception 'invalid_period'; end if;
 return jsonb_build_object(
 'events',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('guests',(
   select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('name',p.display_name) order by p.display_name,g.user_id),'[]')
   from private.agenda_guests g join public.profiles p on p.id=g.user_id
   where g.event_id=e.id and p.is_active)) order by e.starts,e.id)
   from private.agenda_events e where e.starts<p_until and e.ends>p_from
   and (private.is_admin() or exists(select 1 from private.agenda_guests g where g.event_id=e.id and g.user_id=uid))),'[]'),
 'notices',coalesce((select jsonb_agg(n order by n.created desc) from (
   select a.id,a.event_id,a.kind,a.created,e.starts,
   case when a.kind='removed' then null else e.title end as title
   from private.agenda_notices a join private.agenda_events e on e.id=a.event_id
   where a.user_id=uid and not a.seen order by a.created desc limit 50) n),'[]'),
 'prefs',coalesce((select jsonb_build_object('weekly',weekly,'tomorrow',tomorrow)
 from private.agenda_prefs where user_id=uid),'{"weekly":false,"tomorrow":false}'::jsonb));
end;
$$;

create function private.agenda_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); eid uuid:=(p_data->>'id')::uuid;
 ev private.agenda_events; old_event private.agenda_events;
 guests uuid[]; moved boolean:=false; answer text;
 t1 timestamptz; t2 timestamptz;
begin
 if not private.active_user() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action='unread' then
   return to_jsonb((select count(*) from private.agenda_notices where user_id=uid and not seen));
 elsif p_action='read' then
   update private.agenda_notices set seen=true where user_id=uid and id=eid;
   return 'true';
 elsif p_action='preferences' then
   insert into private.agenda_prefs(user_id,weekly,tomorrow) values(uid,(p_data->>'weekly')::boolean,(p_data->>'tomorrow')::boolean)
   on conflict(user_id) do update set weekly=excluded.weekly,tomorrow=excluded.tomorrow;
   return 'true';
 end if;
 if p_action not in ('create','edit','cancel','respond') or p_action is null or eid is null then raise exception 'invalid_action'; end if;
 if p_action<>'respond' and not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if p_action<>'create' then
   select * into old_event from private.agenda_events where id=eid for update;
   if not found or old_event.cancelled or old_event.revision is distinct from (p_data->>'revision')::int then
     raise exception 'stale_event'; end if;
 end if;
 if p_action='respond' then
   answer:=p_data->>'status';
   if old_event.ends<=now() then raise exception 'event_ended'; end if;
   if answer in ('yes','maybe') then
     t1:=(p_data->>'available_from')::timestamptz;
     t2:=(p_data->>'available_to')::timestamptz;
     if t1 is null or t2 is null or t1>=t2 or t1<old_event.starts or t2>old_event.ends then raise exception 'invalid_availability'; end if;
   end if;
   update private.agenda_guests set status=answer,available_from=t1,available_to=t2 where event_id=eid and user_id=uid;
   if not found then raise exception 'access_denied' using errcode='42501'; end if;
   update private.agenda_notices set seen=true where user_id=uid and event_id=eid;
   insert into private.agenda_history(actor,event_id,action,snapshot) values(uid,eid,p_action,jsonb_build_object(
   'status',answer,'from',t1,'to',t2,'revision',old_event.revision));
   return 'true';
 end if;
 if p_action='cancel' then
   update private.agenda_events set cancelled=true,revision=revision+1 where id=eid returning * into ev;
 else
   select array_agg(distinct v::uuid) into guests from jsonb_array_elements_text(p_data->'guests') x(v);
   if coalesce(cardinality(guests),0)=0 or (select count(*) from public.profiles where id=any(guests) and is_active)<>cardinality(guests)
   then raise exception 'invalid_guests'; end if;
   select * into ev from jsonb_populate_record(null::private.agenda_events,p_data-'guests');
   if ev.owner_id is not null and not (ev.owner_id=any(guests)) then raise exception 'invalid_guests'; end if;
   if p_action='create' then
     insert into private.agenda_events(id,title,customer,category,location,notes,starts,ends,owner_id)
     values(eid,ev.title,ev.customer,ev.category,ev.location,ev.notes,ev.starts,ev.ends,ev.owner_id) returning * into ev;
   else
     moved:=ev.starts<>old_event.starts or ev.ends<>old_event.ends;
     update private.agenda_events set title=ev.title,customer=ev.customer,category=ev.category,location=ev.location,
     notes=ev.notes,starts=ev.starts,ends=ev.ends,owner_id=ev.owner_id,revision=revision+1 where id=eid returning * into ev;
   end if;
 end if;
 update private.agenda_notices set seen=true where event_id=eid and not seen;
 if p_action<>'cancel' then
   with removed as (delete from private.agenda_guests where event_id=eid and not(user_id=any(guests)) returning user_id)
   insert into private.agenda_notices(event_id,user_id,kind,revision) select eid,user_id,'removed',ev.revision from removed;
   if moved then update private.agenda_guests set status='pending',available_from=null,available_to=null where event_id=eid; end if;
   insert into private.agenda_notices(event_id,user_id,kind,revision)
   select eid,u,case when g.user_id is null then 'invite' when moved then 'moved' else 'changed' end,ev.revision
   from unnest(guests) x(u) left join private.agenda_guests g on g.event_id=eid and g.user_id=u;
   insert into private.agenda_guests(event_id,user_id) select eid,u from unnest(guests) x(u) on conflict do nothing;
 else
   insert into private.agenda_notices(event_id,user_id,kind,revision)
   select eid,user_id,'cancelled',ev.revision from private.agenda_guests where event_id=eid;
 end if;
 insert into private.agenda_history(actor,event_id,action,snapshot)
 values(uid,eid,p_action,to_jsonb(ev)||jsonb_build_object('guests',(select jsonb_agg(user_id) from private.agenda_guests where event_id=eid)));
 return to_jsonb(eid);
end;
$$;

create function public.agenda_read(p_from timestamptz,p_until timestamptz) returns jsonb language sql stable security invoker set search_path='' as $$
 select private.agenda_read(p_from,p_until);
$$;
create function public.agenda_action(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select private.agenda_action(p_action,p_data);
$$;
revoke all on function private.agenda_action(text,jsonb), public.agenda_action(text,jsonb),
 private.agenda_read(timestamptz,timestamptz), public.agenda_read(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function private.agenda_action(text,jsonb), public.agenda_action(text,jsonb),
 private.agenda_read(timestamptz,timestamptz), public.agenda_read(timestamptz,timestamptz) to authenticated;
