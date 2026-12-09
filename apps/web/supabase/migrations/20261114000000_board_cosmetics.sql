-- Cosmetic Shop pilot: permanent off-chain board ownership and preferences.
-- No sales are enabled by this migration. Product publication is a separate action.
begin;

create table public.cosmetic_products (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (length(name) between 1 and 100),
  category text not null default 'board' check (category = 'board'),
  price_peones integer not null check (price_peones between 1 and 1000000),
  version integer not null default 1 check (version > 0),
  enabled boolean not null default false,
  assets_ready boolean not null default false,
  asset_key text not null check (asset_key ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  created_at timestamptz not null default now()
);

create table public.cosmetic_ownership (
  wallet text not null check (wallet ~ '^0x[0-9a-f]{40}$'),
  product_id text not null references public.cosmetic_products(id) on delete restrict,
  ledger_id bigint not null unique references public.peones_ledger(id) on delete restrict,
  acquired_at timestamptz not null default now(),
  primary key (wallet, product_id)
);

create table public.cosmetic_preferences (
  wallet text primary key check (wallet ~ '^0x[0-9a-f]{40}$'),
  board_product_id text,
  updated_at timestamptz not null default now(),
  foreign key (wallet, board_product_id)
    references public.cosmetic_ownership(wallet, product_id) on delete restrict
);

alter table public.cosmetic_products enable row level security;
alter table public.cosmetic_ownership enable row level security;
alter table public.cosmetic_preferences enable row level security;
revoke all on public.cosmetic_products, public.cosmetic_ownership, public.cosmetic_preferences
  from public, anon, authenticated;
grant select, insert, update on public.cosmetic_products, public.cosmetic_ownership, public.cosmetic_preferences
  to service_role;

create function public.bump_cosmetic_product_version()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if row(new.name, new.category, new.price_peones, new.enabled, new.assets_ready, new.asset_key)
     is distinct from
     row(old.name, old.category, old.price_peones, old.enabled, old.assets_ready, old.asset_key) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end;
$$;
create trigger cosmetic_product_version before update on public.cosmetic_products
for each row execute function public.bump_cosmetic_product_version();
revoke all on function public.bump_cosmetic_product_version() from public, anon, authenticated;

insert into public.cosmetic_products(id, name, price_peones, asset_key)
values ('celestial-board', 'Celestial Board', 15, 'celestial-board');

alter table public.peones_ledger drop constraint peones_ledger_source_check;
alter table public.peones_ledger add constraint peones_ledger_source_check check (source in (
  'daily_tactic', 'daily_streak_bonus', 'daily_lab', 'exercise_completion',
  'labyrinth_completion', 'senda_milestone', 'pack_purchase', 'welcome_pack',
  'coach', 'hint', 'retry', 'save_game', 'labyrinth_key', 'admin_grant', 'shield',
  'cosmetic_purchase', 'novena_book'
));

-- All spend writers use the same per-wallet transaction lock, including wallets
-- with no ledger rows yet. Existing HTTP callers retain the same RPC signature.
create or replace function public.peones_spend(
  p_wallet text, p_amount integer, p_target text, p_target_id text,
  p_idempotency_key text, p_attestation_hash text, p_metadata jsonb,
  p_apply_pro_bypass boolean default false
)
returns table (ledger_id bigint, debited integer, new_balance bigint,
  duplicate boolean, pro_bypass_applied boolean)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_wallet text := lower(p_wallet);
  v_existing public.peones_ledger%rowtype;
  v_balance bigint;
  v_id bigint;
  v_bypass boolean := coalesce(p_apply_pro_bypass, false);
begin
  if v_wallet is null or v_wallet !~ '^0x[0-9a-f]{40}$' or
     p_amount is null or p_amount <= 0 or p_target is null or
     p_target = 'cosmetic_purchase' or p_idempotency_key is null or length(p_idempotency_key) = 0 then
    raise exception 'invalid_input';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_wallet));
  select * into v_existing from public.peones_ledger where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.wallet <> v_wallet or v_existing.event_type <> 'spend' or
       v_existing.source <> p_target or v_existing.source_id is distinct from p_target_id or
       v_existing.amount <> p_amount then
      raise exception 'idempotency_conflict';
    end if;
    select coalesce(balance, 0) into v_balance from public.peones_balances where wallet = v_wallet;
    return query select v_existing.id, case when v_existing.pro_bypass then 0 else v_existing.amount end,
      coalesce(v_balance, 0), true, v_existing.pro_bypass;
    return;
  end if;
  select coalesce(balance, 0) into v_balance from public.peones_balances where wallet = v_wallet;
  v_balance := coalesce(v_balance, 0);
  if not v_bypass and v_balance < p_amount then
    raise exception 'insufficient_balance' using errcode = 'P0001';
  end if;
  insert into public.peones_ledger(wallet, event_type, amount, source, source_id,
    idempotency_key, attestation_hash, metadata, day_utc, pro_bypass)
  values (v_wallet, 'spend', p_amount, p_target, p_target_id, p_idempotency_key,
    p_attestation_hash, p_metadata, (now() at time zone 'utc')::date, v_bypass)
  returning id into v_id;
  return query select v_id, case when v_bypass then 0 else p_amount end,
    v_balance - case when v_bypass then 0 else p_amount end, false, v_bypass;
end;
$$;
revoke all on function public.peones_spend(text, integer, text, text, text, text, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.peones_spend(text, integer, text, text, text, text, jsonb, boolean)
  to service_role;

create function public.purchase_board_cosmetic(
  p_token_hash text, p_product_id text, p_expected_version integer,
  p_expected_price integer, p_idempotency_key text
)
returns jsonb language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_wallet text;
  v_product public.cosmetic_products%rowtype;
  v_existing public.peones_ledger%rowtype;
  v_owned public.cosmetic_ownership%rowtype;
  v_key text;
  v_balance bigint;
  v_ledger_id bigint;
  v_day date := (now() at time zone 'utc')::date;
  v_hash text;
begin
  if p_product_id is null or p_product_id !~ '^[a-z0-9][a-z0-9-]{0,79}$' or
     p_expected_version is null or p_expected_version < 1 or
     p_expected_price is null or p_expected_price < 1 or
     p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9:_-]{1,160}$' then
    raise exception 'invalid_input';
  end if;
  select wallet into v_wallet from public.score_write_sessions
   where token_hash = p_token_hash and authorized_at is not null
     and revoked_at is null and expires_at > clock_timestamp();
  if not found then raise exception 'invalid_session'; end if;

  perform pg_advisory_xact_lock(hashtext(v_wallet));
  -- Revalidate after waiting. The share lock prevents a concurrent revocation
  -- from changing the session while the purchase transaction commits.
  perform 1 from public.score_write_sessions where token_hash = p_token_hash
    and wallet = v_wallet and authorized_at is not null and revoked_at is null
    and expires_at > clock_timestamp() for share;
  if not found then raise exception 'invalid_session'; end if;

  v_key := 'cosmetic:' || v_wallet || ':' || p_idempotency_key;
  select * into v_existing from public.peones_ledger where idempotency_key = v_key;
  if found and (v_existing.wallet <> v_wallet or v_existing.event_type <> 'spend' or
      v_existing.source <> 'cosmetic_purchase' or v_existing.source_id <> p_product_id or
      v_existing.amount <> p_expected_price or
      (v_existing.metadata ->> 'productVersion')::integer is distinct from p_expected_version) then
    raise exception 'idempotency_conflict';
  end if;
  select * into v_owned from public.cosmetic_ownership
    where wallet = v_wallet and product_id = p_product_id;
  if found then
    select coalesce(balance, 0) into v_balance from public.peones_balances where wallet = v_wallet;
    return jsonb_build_object('productId', p_product_id, 'owned', true, 'duplicate', true,
      'ledgerId', v_owned.ledger_id, 'balance', coalesce(v_balance, 0));
  end if;
  if v_existing.id is not null then raise exception 'purchase_state_invalid'; end if;

  select * into v_product from public.cosmetic_products where id = p_product_id for share;
  if not found or v_product.category <> 'board' or v_product.asset_key <> 'celestial-board' or
     not v_product.enabled or not v_product.assets_ready then
    raise exception 'product_unavailable';
  end if;
  if v_product.version <> p_expected_version or v_product.price_peones <> p_expected_price then
    raise exception 'price_changed';
  end if;
  select coalesce(balance, 0) into v_balance from public.peones_balances where wallet = v_wallet;
  v_balance := coalesce(v_balance, 0);
  if v_balance < v_product.price_peones then raise exception 'insufficient_balance'; end if;
  v_hash := 'sha256:' || encode(sha256(convert_to(
    v_wallet || '|spend|' || v_product.price_peones::text || '|cosmetic_purchase|' ||
    p_product_id || '|' || v_day::text || '|' || v_key, 'UTF8')), 'hex');
  insert into public.peones_ledger(wallet, event_type, amount, source, source_id,
    idempotency_key, attestation_hash, metadata, day_utc, pro_bypass)
  values (v_wallet, 'spend', v_product.price_peones, 'cosmetic_purchase', p_product_id,
    v_key, v_hash, jsonb_build_object('productVersion', v_product.version), v_day, false)
  returning id into v_ledger_id;
  insert into public.cosmetic_ownership(wallet, product_id, ledger_id)
    values (v_wallet, p_product_id, v_ledger_id);
  return jsonb_build_object('productId', p_product_id, 'owned', true, 'duplicate', false,
    'ledgerId', v_ledger_id, 'balance', v_balance - v_product.price_peones);
end;
$$;

create function public.equip_board_cosmetic(p_token_hash text, p_product_id text default null)
returns jsonb language plpgsql volatile set search_path = public, pg_temp as $$
declare v_wallet text;
begin
  select wallet into v_wallet from public.score_write_sessions where token_hash = p_token_hash
    and authorized_at is not null and revoked_at is null and expires_at > clock_timestamp();
  if not found then raise exception 'invalid_session'; end if;
  perform pg_advisory_xact_lock(hashtext(v_wallet));
  perform 1 from public.score_write_sessions where token_hash = p_token_hash
    and wallet = v_wallet and authorized_at is not null and revoked_at is null
    and expires_at > clock_timestamp() for share;
  if not found then raise exception 'invalid_session'; end if;
  if p_product_id is not null and not exists (
    select 1 from public.cosmetic_ownership o join public.cosmetic_products p on p.id = o.product_id
    where o.wallet = v_wallet and o.product_id = p_product_id and p.category = 'board'
  ) then raise exception 'not_owned'; end if;
  insert into public.cosmetic_preferences(wallet, board_product_id)
  values (v_wallet, p_product_id)
  on conflict (wallet) do update set board_product_id = excluded.board_product_id, updated_at = now();
  return jsonb_build_object('equippedProductId', p_product_id);
end;
$$;

revoke all on function public.purchase_board_cosmetic(text, text, integer, integer, text)
  from public, anon, authenticated;
revoke all on function public.equip_board_cosmetic(text, text) from public, anon, authenticated;
grant execute on function public.purchase_board_cosmetic(text, text, integer, integer, text) to service_role;
grant execute on function public.equip_board_cosmetic(text, text) to service_role;
commit;
