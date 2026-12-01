-- Dedicated Chesscito Learn Android project. No MiniPay tables are referenced.
create table public.android_learn_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_key text not null check (
    storage_key ~ '^chesscito:(lite:[a-zA-Z0-9_-]{1,64}:)?((progress|labyrinth-best):(rook|bishop|knight|pawn|queen|king)|daily-progress|daily-stars|milestones)$'
    or storage_key in ('chesscito:play:tactics:v1', 'chesscito:mini-arena-best')
  ),
  revision bigint not null check (revision between 1 and 9007199254740991),
  value jsonb not null check (
    jsonb_typeof(value) in ('object', 'null') and octet_length(value::text) <= 65536
  ),
  primary key (user_id, storage_key)
);

alter table public.android_learn_progress enable row level security;
alter table public.android_learn_progress force row level security;
revoke all on public.android_learn_progress from public, anon, authenticated;
grant select, insert, update on public.android_learn_progress to authenticated;

create policy read_own_progress on public.android_learn_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy insert_own_progress on public.android_learn_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy update_own_progress on public.android_learn_progress
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Each install has its own anonymous session. Higher revisions win for each
-- storage key. Replays after a lost response cannot overwrite a newer revision.
create function public.sync_learn_progress(p_changes jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'An authenticated session is required' using errcode = '28000';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' then
    raise exception 'Invalid progress batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) not between 1 and 20 then
    raise exception 'Invalid progress batch size' using errcode = '22023';
  end if;

  insert into public.android_learn_progress as stored (user_id, storage_key, revision, value)
  select owner_id, change->>'key', (change->>'revision')::bigint, change->'value'
  from jsonb_array_elements(p_changes) as change
  on conflict (user_id, storage_key) do update
    set revision = excluded.revision, value = excluded.value
    where stored.revision < excluded.revision;
end;
$$;

revoke all on function public.sync_learn_progress(jsonb) from public, anon, authenticated;
grant execute on function public.sync_learn_progress(jsonb) to authenticated;
