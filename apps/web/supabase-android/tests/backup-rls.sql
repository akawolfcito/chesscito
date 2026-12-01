-- Run only in a disposable local PostgreSQL/Supabase database after migrations.
-- The two fixture accounts and writes roll back on success.
begin;
insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  if public.read_android_backup() is not null then
    raise exception 'Missing profile must have no backup';
  end if;
  perform public.sync_android_backup(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Capitán Alfa', true,
    '[{"piece":"rook","exercise_id":"rook-1","stars":1},{"piece":"rook","exercise_id":"rook-1","stars":3}]',
    '["2026-01-01","2026-01-01"]',
    '{"last_completed_date":"2026-01-01","streak":2,"total_completed":5}', true
  );
  -- Lost response, then another offline install sends an inferior result.
  perform public.sync_android_backup(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, false,
    '[{"piece":"rook","exercise_id":"rook-1","stars":1}]',
    '["2026-01-01","2026-01-02"]', null
  );
  perform public.sync_android_backup(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, false,
    '[{"piece":"rook","exercise_id":"rook-1","stars":1}]',
    '["2026-01-01","2026-01-02"]', null
  );
  if public.read_android_backup() is distinct from
    '{"player_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","nickname":"Capitán Alfa","first_great_session":true,
      "exercises":[{"piece":"rook","exercise_id":"rook-1","stars":3}],
      "focus_days":["2026-01-01","2026-01-02"],
      "legacy_focus":{"last_completed_date":"2026-01-01","streak":2,"total_completed":5}}'::jsonb then
    raise exception 'Owner A backup failed deterministic merge or restore';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if public.read_android_backup() is not null or exists (select from public.android_player_profiles)
    or exists (select from public.android_exercise_bests) or exists (select from public.android_focus_days) then
    raise exception 'B can read A private data';
  end if;
  begin
    perform public.sync_android_backup(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, false, '[]', '[]', null
    );
    raise exception 'B claimed A player UUID';
  exception when insufficient_privilege then null;
  end;
  perform public.sync_android_backup(
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Jugador Bravo', true,
    '[{"piece":"bishop","exercise_id":"bishop-1","stars":2}]', '["2026-01-03"]', null
  );
  if public.read_android_backup()->>'nickname' is distinct from 'Jugador Bravo'
    or (select count(*) from public.android_player_profiles) <> 1
    or (select count(*) from public.android_exercise_bests) <> 1
    or (select count(*) from public.android_focus_days) <> 1 then
    raise exception 'B cannot see own data or sees another owner';
  end if;
  begin
    perform public.sync_android_backup(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, false, '[]', '[]', null
    );
    raise exception 'B replaced own player association with A UUID';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.android_player_profiles set nickname = 'Overwrite' where player_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    raise exception 'B unexpectedly has direct profile write privileges';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.android_exercise_bests set stars = 1;
    raise exception 'B unexpectedly has non-monotonic direct exercise writes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sync_android_backup(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', null, false,
      '[{"piece":"bishop","exercise_id":"bishop-2","stars":4}]', '[]', null
    );
    raise exception 'Invalid star count accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.sync_android_backup(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', null, false,
      '[{"piece":"bishop","exercise_id":"bishop-2","stars":2,"moves":[1,2]}]', '[]', null
    );
    raise exception 'Extra exercise input accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.sync_android_backup(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', null, false, '[]', '["2026-02-30"]', null
    );
    raise exception 'Invalid calendar date accepted';
  exception when datetime_field_overflow or invalid_datetime_format then null;
  end;
  begin
    perform public.sync_android_backup(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'admin', true, '[]', '[]', null
    );
    raise exception 'Blocked nickname accepted';
  exception when check_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  if public.read_android_backup()->>'nickname' is distinct from 'Capitán Alfa'
    or (select count(*) from public.android_player_profiles) <> 1
    or (select count(*) from public.android_exercise_bests) <> 1
    or (select count(*) from public.android_focus_days) <> 2 then
    raise exception 'A cannot see own data or sees another owner';
  end if;
  if has_function_privilege('anon', 'public.read_android_backup()', 'execute')
    or has_function_privilege('anon', 'public.sync_android_backup(uuid,text,boolean,jsonb,jsonb,jsonb,boolean)', 'execute')
    or has_table_privilege('anon', 'public.android_player_profiles', 'select')
    or has_table_privilege('authenticated', 'public.android_learn_progress', 'select')
    or has_function_privilege('authenticated', 'public.sync_learn_progress(jsonb)', 'execute') then
    raise exception 'Unexpected anonymous or old API privileges';
  end if;
end;
$$;

reset role;
rollback;
