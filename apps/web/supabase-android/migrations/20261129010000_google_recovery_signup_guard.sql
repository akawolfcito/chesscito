-- Apply to the isolated Android database before configuring the Auth hook.
-- Existing users can sign in and link identities through Supabase Auth.
create or replace function public.android_before_user_created(event jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when event #> '{user,is_anonymous}' = 'true'::jsonb
    then '{}'::jsonb
    else '{"error":{"http_code":403,"message":"Google recovery requires an existing linked Chesscito account."}}'::jsonb
  end
$$;

revoke all on function public.android_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.android_before_user_created(jsonb) to supabase_auth_admin;
