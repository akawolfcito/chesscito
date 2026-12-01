-- Apply only to the dedicated Chesscito Learn Android project.
-- Preserve any staging data while retiring the untyped revision-based API.
revoke all on public.android_learn_progress from public, anon, authenticated;
revoke all on function public.sync_learn_progress(jsonb) from public, anon, authenticated;

create table public.android_player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  player_id uuid not null unique check (
    player_id::text ~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'
  ),
  nickname text check (
    nickname is null or (
      char_length(nickname) between 3 and 18
      and nickname = btrim(nickname)
      and nickname ~ '^[[:alnum:] _-]+$'
      and lower(nickname) not in (
        'admin', 'administrator', 'moderator', 'mod', 'chesscito', 'support', 'system', 'null', 'undefined'
      )
    )
  ),
  first_great_session boolean not null default false,
  -- A pre-1.3 snapshot knows its lifetime total, final date and final streak.
  -- Keep that single anchor without inventing dates for older completions.
  legacy_focus_last_date date,
  legacy_focus_streak integer,
  legacy_focus_total integer,
  check (
    (legacy_focus_last_date is null and legacy_focus_streak is null and legacy_focus_total is null)
    or (
      legacy_focus_last_date is not null and legacy_focus_streak is not null and legacy_focus_total is not null
      and legacy_focus_streak between 1 and legacy_focus_total and legacy_focus_total <= 1000000
    )
  )
);

create table public.android_exercise_bests (
  user_id uuid not null references public.android_player_profiles(user_id) on delete cascade,
  piece text not null check (piece in ('rook', 'bishop', 'knight', 'pawn', 'queen', 'king')),
  exercise_id text not null check (exercise_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'),
  stars smallint not null check (stars between 1 and 3),
  primary key (user_id, piece, exercise_id)
);

create table public.android_focus_days (
  user_id uuid not null references public.android_player_profiles(user_id) on delete cascade,
  focus_day date not null,
  primary key (user_id, focus_day)
);

alter table public.android_player_profiles enable row level security;
alter table public.android_player_profiles force row level security;
alter table public.android_exercise_bests enable row level security;
alter table public.android_exercise_bests force row level security;
alter table public.android_focus_days enable row level security;
alter table public.android_focus_days force row level security;
revoke all on public.android_player_profiles, public.android_exercise_bests, public.android_focus_days
  from public, anon, authenticated;
grant select on public.android_player_profiles, public.android_exercise_bests, public.android_focus_days
  to authenticated;

create policy read_own_android_profile on public.android_player_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy read_own_android_exercises on public.android_exercise_bests
  for select to authenticated using ((select auth.uid()) = user_id);
create policy read_own_android_focus on public.android_focus_days
  for select to authenticated using ((select auth.uid()) = user_id);

-- Only this validated write entry point receives table mutation privileges via
-- its owner. Every insert/update binds to auth.uid(); even a caller that knows
-- another player's UUID cannot claim it. No client can call arbitrary SQL.
create function public.sync_android_backup(
  p_player uuid,
  p_nickname text,
  p_nickname_changed boolean,
  p_exercises jsonb,
  p_focus_days jsonb,
  p_legacy_focus jsonb,
  p_first_great_session boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  stored_player uuid;
  legacy_last date;
  legacy_streak integer;
  legacy_total integer;
  utc_today date := (pg_catalog.now() at time zone 'UTC')::date;
begin
  if owner_id is null then
    raise exception 'An authenticated session is required' using errcode = '28000';
  end if;
  if p_player is null or p_nickname_changed is null or p_first_great_session is null
    or (p_nickname_changed and p_nickname is null) then
    raise exception 'Invalid Android profile' using errcode = '22023';
  end if;
  if jsonb_typeof(p_exercises) is distinct from 'array'
    or jsonb_typeof(p_focus_days) is distinct from 'array' then
    raise exception 'Invalid Android progress batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_exercises) > 1200 or jsonb_array_length(p_focus_days) > 10000
    or octet_length(p_exercises::text) > 262144 or octet_length(p_focus_days::text) > 150000 then
    raise exception 'Android progress batch is too large' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_exercises) as exercise(item)
    where jsonb_typeof(item) is distinct from 'object'
      or (case when jsonb_typeof(item) = 'object' then item - array['piece', 'exercise_id', 'stars'] end)
           is distinct from '{}'::jsonb
      or jsonb_typeof(item->'piece') is distinct from 'string'
      or jsonb_typeof(item->'exercise_id') is distinct from 'string'
      or jsonb_typeof(item->'stars') is distinct from 'number'
      or item->>'piece' not in ('rook', 'bishop', 'knight', 'pawn', 'queen', 'king')
      or not (item->>'exercise_id' ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$')
      or not (item->>'stars' ~ '^[1-3]$')
  ) then
    raise exception 'Invalid Android exercise' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements_text(p_focus_days) as completion(day)
    where day is null or day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or case when day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then day::date > utc_today else false end
  ) then
    raise exception 'Invalid Android Focus day' using errcode = '22023';
  end if;

  if p_legacy_focus is not null and p_legacy_focus <> 'null'::jsonb then
    if jsonb_typeof(p_legacy_focus) is distinct from 'object'
      or (case when jsonb_typeof(p_legacy_focus) = 'object'
          then p_legacy_focus - array['last_completed_date', 'streak', 'total_completed'] end)
          is distinct from '{}'::jsonb
      or not coalesce(p_legacy_focus->>'last_completed_date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$', false)
      or jsonb_typeof(p_legacy_focus->'last_completed_date') is distinct from 'string'
      or not coalesce(p_legacy_focus->>'streak' ~ '^[1-9][0-9]{0,6}$', false)
      or not coalesce(p_legacy_focus->>'total_completed' ~ '^[1-9][0-9]{0,6}$', false)
      or jsonb_typeof(p_legacy_focus->'streak') is distinct from 'number'
      or jsonb_typeof(p_legacy_focus->'total_completed') is distinct from 'number' then
      raise exception 'Invalid historical Android Focus state' using errcode = '22023';
    end if;
    legacy_last := (p_legacy_focus->>'last_completed_date')::date;
    legacy_streak := (p_legacy_focus->>'streak')::integer;
    legacy_total := (p_legacy_focus->>'total_completed')::integer;
    if legacy_last > utc_today or legacy_streak > legacy_total or legacy_total > 1000000 then
      raise exception 'Invalid historical Android Focus state' using errcode = '22023';
    end if;
  end if;

  begin
    insert into public.android_player_profiles (user_id, player_id, nickname)
    values (owner_id, p_player, p_nickname)
    on conflict (user_id) do nothing;
  exception when unique_violation then
    raise exception 'Android player association is unavailable' using errcode = '42501';
  end;

  -- Serialize concurrent writes for one player. The player UUID never changes.
  select profile.player_id into stored_player
    from public.android_player_profiles as profile
    where profile.user_id = owner_id
    for update;
  if stored_player is distinct from p_player then
    raise exception 'Android player association is unavailable' using errcode = '42501';
  end if;

  update public.android_player_profiles as profile
  set nickname = case when p_nickname_changed then p_nickname else profile.nickname end,
      first_great_session = profile.first_great_session or p_first_great_session
  where profile.user_id = owner_id and (
    (p_nickname_changed and profile.nickname is distinct from p_nickname)
    or (p_first_great_session and not profile.first_great_session)
  );

  if legacy_last is not null then
    update public.android_player_profiles as profile
    set legacy_focus_last_date = legacy_last, legacy_focus_streak = legacy_streak, legacy_focus_total = legacy_total
    where profile.user_id = owner_id and (
      profile.legacy_focus_last_date is null
      or (profile.legacy_focus_total, profile.legacy_focus_last_date, profile.legacy_focus_streak)
         < (legacy_total, legacy_last, legacy_streak)
    );
  end if;

  insert into public.android_exercise_bests as stored (user_id, piece, exercise_id, stars)
  select owner_id, item->>'piece', item->>'exercise_id', max((item->>'stars')::smallint)
  from jsonb_array_elements(p_exercises) as exercise(item)
  group by item->>'piece', item->>'exercise_id'
  on conflict (user_id, piece, exercise_id) do update set stars = excluded.stars
  where excluded.stars > stored.stars;

  insert into public.android_focus_days (user_id, focus_day)
  select owner_id, day::date from jsonb_array_elements_text(p_focus_days) as completion(day)
  on conflict (user_id, focus_day) do nothing;
end;
$$;

create function public.read_android_backup()
returns jsonb
language sql stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'player_id', profile.player_id,
    'nickname', profile.nickname,
    'first_great_session', profile.first_great_session,
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'piece', exercise.piece, 'exercise_id', exercise.exercise_id, 'stars', exercise.stars
      ) order by exercise.piece, exercise.exercise_id)
      from public.android_exercise_bests as exercise where exercise.user_id = profile.user_id
    ), '[]'::jsonb),
    'focus_days', coalesce((
      select jsonb_agg(to_char(completion.focus_day, 'YYYY-MM-DD') order by completion.focus_day)
      from public.android_focus_days as completion where completion.user_id = profile.user_id
    ), '[]'::jsonb),
    'legacy_focus', case when profile.legacy_focus_last_date is not null then jsonb_build_object(
      'last_completed_date', to_char(profile.legacy_focus_last_date, 'YYYY-MM-DD'),
      'streak', profile.legacy_focus_streak,
      'total_completed', profile.legacy_focus_total
    ) end
  )
  from public.android_player_profiles as profile
  where profile.user_id = (select auth.uid());
$$;

revoke all on function public.sync_android_backup(uuid, text, boolean, jsonb, jsonb, jsonb, boolean)
  from public, anon, authenticated;
revoke all on function public.read_android_backup() from public, anon, authenticated;
grant execute on function public.sync_android_backup(uuid, text, boolean, jsonb, jsonb, jsonb, boolean)
  to authenticated;
grant execute on function public.read_android_backup() to authenticated;
