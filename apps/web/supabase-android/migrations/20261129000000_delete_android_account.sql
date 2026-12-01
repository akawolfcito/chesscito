-- Apply only to the dedicated Chesscito Learn Android project.
-- The Auth user is the root of all Android backup FKs and Auth-owned sessions.
-- A single delete keeps cascades atomic and makes retries safe.
begin;

create function public.delete_android_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'An authenticated session is required' using errcode = '28000';
  end if;

  delete from auth.users as account where account.id = owner_id;
end;
$$;

revoke all on function public.delete_android_account() from public, anon, authenticated, service_role;
grant execute on function public.delete_android_account() to authenticated;

commit;
