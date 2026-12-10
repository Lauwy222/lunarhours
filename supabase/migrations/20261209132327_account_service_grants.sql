-- Account administration needs explicit privileges even for service_role.
-- Keep these limited to the columns managed by the verified Edge Function.
grant select on public.profiles to service_role;
grant update(display_name,is_active) on public.profiles to service_role;
