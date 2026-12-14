-- Disambiguate the list alias from the record used by detail and review.
create or replace function private.customer_desk(act text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare e private.agenda_events; r private.change_requests; w private.work_orders;
begin
 if not private.is_admin() then raise exception 'access_denied' using errcode='42501'; end if;
 if act='pending' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',appt.id,'starts',appt.starts,'title',appt.title,'customer',c.name) order by appt.starts)
   from private.agenda_events appt join private.customers c on c.id=appt.customer_id
   where not appt.cancelled and exists(select from private.change_requests q join private.customer_delivery m on q.delivery_id=m.id
    where m.event_id=appt.id and q.status='pending')),'[]');
 end if;
 select * into e from private.agenda_events where id=(d->>'id')::uuid and customer_id is not null for update;
 if not found then raise exception 'invalid_event'; end if;
 if act='detail' then
  return jsonb_build_object('email',(select email from private.customers where id=e.customer_id),
   'deliveries',coalesce((select jsonb_agg(jsonb_build_object('days',days,'status',status,'created',created)) from private.customer_delivery where event_id=e.id),'[]'),
   'requests',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'message',q.message,'created',q.created,'status',q.status) order by q.created desc)
      from private.change_requests q join private.customer_delivery m on m.id=q.delivery_id where m.event_id=e.id),'[]'));
 end if;
 if act not in ('accept','decline') or act is null or e.cancelled or e.revision is distinct from (d->>'revision')::int then raise exception 'stale_event'; end if;
 select q.* into r from private.change_requests q join private.customer_delivery m on m.id=q.delivery_id
  where q.id=(d->>'request')::uuid and m.event_id=e.id and q.status='pending' for update of q;
 if not found then raise exception 'stale_request'; end if;
 if act='accept' then
   if e.starts<=now() or coalesce(length(btrim(d->>'title')),0) not between 1 and 120 then raise exception 'invalid_event'; end if;
   update private.work_orders set title=btrim(d->>'title'),updated=now(),revision=revision+1 where id=e.work_order_id and status not in ('done','cancelled') returning * into w;
   if not found then raise exception 'closed_order'; end if;
   update private.agenda_events set title=w.title,customer_work=btrim(d->>'work'),revision=revision+1 where id=e.id returning * into e;
   update private.agenda_notices set seen=true where event_id=e.id;
   insert into private.agenda_notices(event_id,user_id,kind,revision) select e.id,g.user_id,'changed',e.revision from private.agenda_guests g where g.event_id=e.id;
   insert into private.order_history(order_id,actor,action,snapshot) values(w.id,auth.uid(),'update',to_jsonb(w));
 end if;
 update private.change_requests set status=case when act='accept' then 'accepted' else 'declined' end,reviewed_by=auth.uid(),reviewed_at=now() where id=r.id;
 insert into private.agenda_history(actor,event_id,action,snapshot) values(auth.uid(),e.id,act,to_jsonb(e)||jsonb_build_object('request',r.id));
 return 'true';
end $$;
