create or replace function private.validate_entry() returns trigger
language plpgsql set search_path = '' as $$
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
 new.description:=regexp_replace(new.description,'^[[:space:]]+|[[:space:]]+$','','g');
 new.notes:=nullif(regexp_replace(new.notes,'^[[:space:]]+|[[:space:]]+$','','g'),'');
 new.customer_reference:=nullif(regexp_replace(new.customer_reference,'^[[:space:]]+|[[:space:]]+$','','g'),'');
 if tg_op='INSERT' then new.created_at:=now(); end if;
 new.updated_at:=now();
 return new;
end $$;
