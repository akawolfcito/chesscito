#!/usr/bin/env python3
"""Run genuine SQL transaction tests in a disposable, socket-only PostgreSQL.

Requires local PostgreSQL 14+ binaries on PATH, or --pg-bin PATH. Does not read
application environment files, accept a database URL, or connect to an existing
cluster. No Supabase, wallet, blockchain or production credentials are used.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

APP = Path(__file__).resolve().parents[2]
MIGRATIONS = APP / "supabase" / "migrations"
PARSER = argparse.ArgumentParser(description=__doc__)
PARSER.add_argument("--pg-bin", default="")
ARGS, UNIT_ARGS = PARSER.parse_known_args()
PG_BIN = Path(ARGS.pg_bin) if ARGS.pg_bin else Path(shutil.which("psql") or "/opt/homebrew/opt/postgresql@17/bin/psql").parent


class BoardCosmeticTransactions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for binary in ("initdb", "pg_ctl", "psql"):
            if not (PG_BIN / binary).is_file():
                raise RuntimeError("Install local PostgreSQL 14+ or pass --pg-bin; no remote database is supported")
        cls.temp = tempfile.TemporaryDirectory(prefix="chesscito-cosmetics-")
        cls.root = Path(cls.temp.name)
        cls.data = cls.root / "data"
        cls.socket = cls.root / "socket"
        cls.socket.mkdir(mode=0o700)
        cls.env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
        cls.env["PGPASSFILE"] = str(cls.root / "no-password-file")
        def run(binary, *args):
            result = subprocess.run([str(PG_BIN / binary), *args], env=cls.env, capture_output=True, text=True)
            if result.returncode:
                raise RuntimeError(f"Local PostgreSQL {binary} failed; no remote connection attempted")
        run("initdb", "-D", str(cls.data), "-U", "cosmetic_test", "-A", "trust", "--no-locale", "-E", "UTF8")
        # Unix socket directory is unique and private; TCP is disabled entirely.
        run("pg_ctl", "-D", str(cls.data), "-l", str(cls.root / "postgres.log"),
            "-o", f"-k {cls.socket} -p 55487 -c listen_addresses='' -c unix_socket_permissions=0700", "-w", "start")
        cls.addClassCleanup(cls.stop_cluster)
        cls.sql("create role anon; create role authenticated; create role service_role bypassrls; "
                "grant usage on schema public to service_role; "
                "alter default privileges in schema public grant all on tables to service_role; "
                "alter default privileges in schema public grant all on sequences to service_role; "
                "alter default privileges in schema public grant execute on functions to service_role;")
        for name in (
            "20260607000000_peones_ledger_init.sql",
            "20260608000000_peones_spend_rpc.sql",
            "20260701150000_peones_shield_source.sql",
            "20260730000000_score_write_sessions.sql",
            "20261114000000_board_cosmetics.sql",
        ):
            cls.sql((MIGRATIONS / name).read_text())
        if cls.sql("select enabled || '|' || assets_ready || '|' || price_peones from public.cosmetic_products where id='celestial-board'") != "false|false|15":
            raise AssertionError("Migration must seed the pilot at 15 Peones with sales and assets approval disabled")

    @classmethod
    def stop_cluster(cls):
        subprocess.run([str(PG_BIN / "pg_ctl"), "-D", str(cls.data), "-m", "immediate", "-w", "stop"],
                       env=cls.env, capture_output=True, text=True)
        cls.temp.cleanup()

    @classmethod
    def sql(cls, statement, error=None):
        result = subprocess.run(
            [str(PG_BIN / "psql"), "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", str(cls.socket),
             "-p", "55487", "-U", "cosmetic_test", "-d", "postgres"],
            input=statement, capture_output=True, text=True, env=cls.env)
        if error:
            if result.returncode == 0 or error not in result.stderr:
                raise AssertionError(f"Expected local SQL outcome: {error}")
            return error
        if result.returncode:
            # Avoid printing SQL arguments or session material on failures.
            code = next((line.split("ERROR:", 1)[1].strip() for line in result.stderr.splitlines() if "ERROR:" in line), "unknown")
            raise AssertionError(f"Local SQL failed: {code}")
        return result.stdout.strip()

    def setUp(self):
        self.sql("truncate public.cosmetic_preferences, public.cosmetic_ownership, public.peones_ledger, public.score_write_sessions restart identity; "
                 "delete from public.cosmetic_products where id <> 'celestial-board'; "
                 "update public.cosmetic_products set enabled=true, assets_ready=true, price_peones=15 where id='celestial-board';")
        self.wallet = "0x" + "1" * 40
        # These values are synthetic database fixture hashes, never bearer tokens.
        self.session = "a" * 64
        self.seed_session(self.wallet, self.session, "1" * 32)
        self.version = int(self.sql("select version from public.cosmetic_products where id='celestial-board'"))

    def seed_session(self, wallet, fixture_hash, session_id):
        self.sql(f"insert into public.score_write_sessions(session_id,wallet,surface,token_hash,issued_at,expires_at,challenge_expires_at,max_saves,authorized_at) "
                 f"values('{session_id}','{wallet}','learn','{fixture_hash}',now(),now()+interval '1 hour',now()+interval '1 minute',100,now())")

    def credit(self, amount, wallet=None):
        wallet = wallet or self.wallet
        self.sql(f"insert into public.peones_ledger(wallet,event_type,amount,source,idempotency_key,attestation_hash,day_utc) "
                 f"values('{wallet}','earn',{amount},'admin_grant','fixture-{wallet}','fixture',current_date)")

    def purchase_sql(self, key="request-1", product="celestial-board", price=15, version=None, fixture_hash=None):
        version = self.version if version is None else version
        fixture_hash = fixture_hash or self.session
        return f"set role service_role; select public.purchase_board_cosmetic('{fixture_hash}','{product}',{version},{price},'{key}');"

    def purchase(self, **args):
        return json.loads(self.sql(self.purchase_sql(**args)))

    def balance(self):
        return int(self.sql(f"select coalesce((select balance from public.peones_balances where wallet='{self.wallet}'),0)"))

    def add_product(self, product="second-board"):
        self.sql(f"insert into public.cosmetic_products(id,name,price_peones,asset_key,enabled,assets_ready) values('{product}','Test Board',15,'celestial-board',true,true)")

    def test_01_valid_purchase(self):
        self.credit(20)
        result = self.purchase()
        self.assertEqual((result["owned"], result["duplicate"], result["balance"]), (True, False, 5))
        self.assertEqual(self.sql("select count(*) from public.cosmetic_ownership"), "1")
        self.assertEqual(self.sql("select pro_bypass from public.peones_ledger where source='cosmetic_purchase'"), "f")
        self.assertEqual(self.sql("select length(attestation_hash) from public.peones_ledger where source='cosmetic_purchase'"), "71")

    def test_02_insufficient_balance_is_unchanged(self):
        self.credit(14)
        self.sql(self.purchase_sql(), error="insufficient_balance")
        self.assertEqual(self.balance(), 14)
        self.assertEqual(self.sql("select count(*) from public.cosmetic_ownership"), "0")
        self.assertEqual(self.sql("select count(*) from public.peones_ledger where event_type='spend'"), "0")

    def test_03_retry_and_new_key_never_recharge(self):
        self.credit(15)
        first = self.purchase()
        retry = self.purchase()
        new_request = self.purchase(key="request-2")
        self.assertEqual(first["ledgerId"], retry["ledgerId"])
        self.assertTrue(retry["duplicate"])
        self.assertTrue(new_request["duplicate"])
        self.assertEqual(self.balance(), 0)
        self.assertEqual(self.sql("select count(*) from public.peones_ledger where event_type='spend'"), "1")

    def test_04_double_click_and_concurrent_duplicate_requests(self):
        self.credit(15)
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda _: self.purchase(), range(8)))
        self.assertEqual(sum(not r["duplicate"] for r in results), 1)
        self.assertEqual(len({r["ledgerId"] for r in results}), 1)
        self.assertEqual(self.balance(), 0)
        self.assertEqual(self.sql("select count(*) from public.cosmetic_ownership"), "1")

    def test_05_concurrent_distinct_keys_same_product(self):
        self.credit(15)
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda n: self.purchase(key=f"request-{n}"), range(8)))
        self.assertEqual(sum(not r["duplicate"] for r in results), 1)
        self.assertEqual(self.sql("select count(*) from public.peones_ledger where event_type='spend'"), "1")

    def test_06_competing_products_cannot_overspend(self):
        self.credit(20)
        self.add_product()
        requests = [self.purchase_sql(), self.purchase_sql(key="second-request", product="second-board", version=1)]
        def attempt(statement):
            try:
                return self.sql(statement)
            except AssertionError as exc:
                self.assertIn("insufficient_balance", str(exc))
                return None
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(attempt, requests))
        self.assertEqual(sum(r is not None for r in results), 1)
        self.assertEqual(self.balance(), 5)

    def test_07_concurrency_with_existing_hint_shield_coach(self):
        for target, cost in (("hint", 2), ("shield", 5), ("coach", 10)):
            with self.subTest(target=target):
                self.setUp()
                self.credit(15)
                statements = [self.purchase_sql(),
                    f"set role service_role; select * from public.peones_spend('{self.wallet}',{cost},'{target}','fixture','spend:{target}:fixture','fixture',null,false)"]
                def attempt(statement):
                    try:
                        return self.sql(statement)
                    except AssertionError as exc:
                        self.assertIn("insufficient_balance", str(exc))
                        return None
                with ThreadPoolExecutor(max_workers=2) as pool:
                    results = list(pool.map(attempt, statements))
                self.assertEqual(sum(r is not None for r in results), 1)
                self.assertGreaterEqual(self.balance(), 0)
                self.assertEqual(self.sql("select count(*) from public.peones_ledger where event_type='spend'"), "1")

    def test_08_full_rollback_if_ownership_write_fails(self):
        self.credit(20)
        self.sql("create function public.cosmetic_test_abort() returns trigger language plpgsql as $$ begin raise exception 'fixture_abort'; end $$; "
                 "create trigger cosmetic_test_abort before insert on public.cosmetic_ownership for each row execute function public.cosmetic_test_abort()")
        try:
            self.sql(self.purchase_sql(), error="fixture_abort")
            self.assertEqual(self.balance(), 20)
            self.assertEqual(self.sql("select count(*) from public.peones_ledger where event_type='spend'"), "0")
            self.assertEqual(self.sql("select count(*) from public.cosmetic_ownership"), "0")
        finally:
            self.sql("drop trigger cosmetic_test_abort on public.cosmetic_ownership; drop function public.cosmetic_test_abort()")

    def test_09_equip_requires_ownership_and_can_restore_free(self):
        equip = f"set role service_role; select public.equip_board_cosmetic('{self.session}','celestial-board')"
        self.sql(equip, error="not_owned")
        self.credit(15)
        self.purchase()
        self.assertEqual(json.loads(self.sql(equip))["equippedProductId"], "celestial-board")
        restored = json.loads(self.sql(f"set role service_role; select public.equip_board_cosmetic('{self.session}',null)"))
        self.assertIsNone(restored["equippedProductId"])

    def test_10_persistence_across_independent_device_sessions(self):
        self.credit(15)
        self.purchase()
        second_session = "b" * 64
        self.seed_session(self.wallet, second_session, "2" * 32)
        self.sql(f"set role service_role; select public.equip_board_cosmetic('{second_session}','celestial-board')")
        # Each sql() uses a new connection; both devices share durable ownership/preference.
        self.assertEqual(self.sql(f"select board_product_id from public.cosmetic_preferences where wallet='{self.wallet}'"), "celestial-board")
        self.assertTrue(self.purchase(fixture_hash=second_session)["duplicate"])

    def test_11_session_authorization_expiry_and_revocation(self):
        self.credit(20)
        self.sql(self.purchase_sql(fixture_hash="c" * 64), error="invalid_session")
        self.sql("update public.score_write_sessions set expires_at=now()-interval '1 second'")
        self.sql(self.purchase_sql(), error="invalid_session")
        self.sql("update public.score_write_sessions set expires_at=now()+interval '1 hour',revoked_at=now()")
        self.sql(self.purchase_sql(), error="invalid_session")
        self.assertEqual(self.balance(), 20)

    def test_12_other_wallet_cannot_equip_owned_board(self):
        self.credit(15)
        self.purchase()
        other = "0x" + "2" * 40
        self.seed_session(other, "b" * 64, "2" * 32)
        self.sql(f"set role service_role; select public.equip_board_cosmetic('{'b' * 64}','celestial-board')", error="not_owned")

    def test_13_price_version_and_publication_guards(self):
        self.credit(20)
        self.sql(self.purchase_sql(price=1), error="price_changed")
        self.sql(self.purchase_sql(version=self.version + 1), error="price_changed")
        self.sql("update public.cosmetic_products set price_peones=16 where id='celestial-board'")
        self.assertEqual(int(self.sql("select version from public.cosmetic_products where id='celestial-board'")), self.version + 1)
        self.sql(self.purchase_sql(), error="price_changed")
        self.sql("update public.cosmetic_products set enabled=false where id='celestial-board'")
        self.sql(self.purchase_sql(), error="product_unavailable")
        self.sql("update public.cosmetic_products set enabled=true,assets_ready=false where id='celestial-board'")
        self.sql(self.purchase_sql(), error="product_unavailable")
        self.assertEqual(self.balance(), 20)

    def test_14_owned_board_survives_sale_retirement(self):
        self.credit(15)
        self.purchase()
        self.sql("update public.cosmetic_products set enabled=false,price_peones=16 where id='celestial-board'")
        self.assertTrue(self.purchase()["duplicate"])
        self.sql(f"set role service_role; select public.equip_board_cosmetic('{self.session}','celestial-board')")
        self.assertEqual(self.balance(), 0)

    def test_15_idempotency_key_is_bound_to_product_and_price(self):
        self.credit(30)
        self.purchase()
        self.add_product()
        self.sql(self.purchase_sql(product="second-board", version=1), error="idempotency_conflict")
        self.sql(self.purchase_sql(price=16), error="idempotency_conflict")
        self.assertEqual(self.balance(), 15)

    def test_16_client_roles_cannot_execute_mutations_or_read_ownership(self):
        for role in ("anon", "authenticated"):
            self.assertEqual(self.sql(f"select has_function_privilege('{role}','public.purchase_board_cosmetic(text,text,integer,integer,text)','execute')"), "f")
            self.assertEqual(self.sql(f"select has_function_privilege('{role}','public.equip_board_cosmetic(text,text)','execute')"), "f")
            self.assertEqual(self.sql(f"select has_table_privilege('{role}','public.cosmetic_ownership','select')"), "f")

    def test_17_existing_pro_bypass_stays_available_only_to_legacy_consumptions(self):
        result = self.sql(f"set role service_role; select debited from public.peones_spend('{self.wallet}',10,'coach','fixture','bypass:fixture','fixture',null,true)")
        self.assertEqual(result, "0")
        self.assertEqual(self.balance(), 0)
        self.sql(self.purchase_sql(), error="insufficient_balance")

    def test_18_unreviewed_asset_family_cannot_be_purchased(self):
        self.credit(20)
        self.add_product()
        self.sql("update public.cosmetic_products set asset_key='unreviewed-art' where id='second-board'")
        self.sql(self.purchase_sql(product="second-board", version=2), error="product_unavailable")
        self.assertEqual(self.balance(), 20)

    def test_19_empty_wallets_cannot_create_negative_balances(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda n: self.sql(self.purchase_sql(key=f"empty-{n}"), error="insufficient_balance"), range(4)))
        self.assertEqual(len(results), 4)
        self.assertEqual(self.balance(), 0)
        self.assertEqual(self.sql("select count(*) from public.cosmetic_ownership"), "0")


if __name__ == "__main__":
    unittest.main(argv=[__file__, *UNIT_ARGS], verbosity=2)
