-- Run only on a disposable local PostgreSQL/Supabase database after migrations.
-- Fixtures and DDL roll back on success.
begin;

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

-- First migration's retired staging table remains FK-linked and must also go.
insert into public.android_learn_progress (user_id, storage_key, revision, value)
values ('11111111-1111-4111-8111-111111111111', 'chesscito:progress:rook', 1, '{}'),
       ('22222222-2222-4222-8222-222222222222', 'chesscito:progress:rook', 1, '{}');

create table public.android_delete_restrict_fixture (
  owner_id uuid primary key references auth.users(id) on delete restrict
);
insert into public.android_delete_restrict_fixture
values ('11111111-1111-4111-8111-111111111111');

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  if has_function_privilege('anon', 'public.delete_android_account()', 'execute')
    or has_function_privilege('service_role', 'public.delete_android_account()', 'execute')
    or exists (
      select 1 from pg_proc
      where pronamespace = 'public'::regnamespace and proname = 'delete_android_account' and pronargs <> 0
    ) then
    raise exception 'Account deletion must accept only the authenticated caller';
  end if;

  begin
    perform public.delete_android_account();
    raise exception 'Missing subject was accepted';
  exception when invalid_authorization_specification then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select public.sync_android_backup(
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Fixture Bravo', true,
  '[{"piece":"bishop","exercise_id":"bishop-1","stars":2}]', '["2026-01-02"]', null
);

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.sync_android_backup(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fixture Alpha', true,
  '[{"piece":"rook","exercise_id":"rook-1","stars":3}]', '["2026-01-01"]', null
);

do $$
begin
  begin
    perform public.delete_android_account();
    raise exception 'Expected the restrictive fixture to reject deletion';
  exception when foreign_key_violation or sqlstate '23001' then null;
  end;
  if public.read_android_backup()->>'nickname' is distinct from 'Fixture Alpha' then
    raise exception 'A failed deletion left partially deleted progress';
  end if;
end;
$$;

reset role;
drop table public.android_delete_restrict_fixture;
set local role authenticated;

select public.delete_android_account();
select public.delete_android_account();
do $$
begin
  if public.read_android_backup() is not null then
    raise exception 'Deleted account can still read its backup';
  end if;

  -- A previously issued access JWT can outlive Auth deletion. Its subject
  -- cannot recreate a backup because the Auth parent FK is gone.
  begin
    perform public.sync_android_backup(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fixture Alpha', true,
      '[{"piece":"rook","exercise_id":"rook-1","stars":3}]', '[]', null
    );
    raise exception 'Deleted account recreated a backup';
  exception when foreign_key_violation or invalid_authorization_specification then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if public.read_android_backup()->>'nickname' is distinct from 'Fixture Bravo'
    or (select count(*) from public.android_exercise_bests) <> 1
    or (select count(*) from public.android_focus_days) <> 1 then
    raise exception 'Another account was changed by deletion';
  end if;
end;
$$;

reset role;
do $$
declare
  deleted_id constant uuid := '11111111-1111-4111-8111-111111111111';
  untouched_id constant uuid := '22222222-2222-4222-8222-222222222222';
begin
  if exists (select from auth.users where id = deleted_id)
    or exists (select from public.android_player_profiles where user_id = deleted_id)
    or exists (select from public.android_exercise_bests where user_id = deleted_id)
    or exists (select from public.android_focus_days where user_id = deleted_id)
    or exists (select from public.android_learn_progress where user_id = deleted_id) then
    raise exception 'Deleted account retained Auth or Android backup rows';
  end if;
  if not exists (select from auth.users where id = untouched_id)
    or not exists (select from public.android_learn_progress where user_id = untouched_id) then
    raise exception 'Deletion changed another account or its retired fixture';
  end if;
end;
$$;

rollback;
