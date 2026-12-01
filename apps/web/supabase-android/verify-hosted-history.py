"""Read-only history and schema guard for the isolated Learn Android project."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

REF = "zqzgtkdwhoammgcdoysl"
ORG = "kerlxqsuqsfmmevojrng"
HISTORY = {
    "20261129042648": "20261128000000_learn_progress",
    "20261129042652": "20261128010000_minimal_android_backup",
    "20261129042656": "20261129000000_delete_android_account",
    "20261129063702": "20261129010000_google_recovery_signup_guard",
}
TABLES = {
    "android_player_profiles", "android_exercise_bests",
    "android_focus_days", "android_learn_progress",
}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cli-workdir", type=Path, help="Create a fresh CLI mirror after hosted history validation")
    options = parser.parse_args()
    token = os.environ.get("SUPABASE_MANAGEMENT_TOKEN")
    if not token:
        try:
            token = subprocess.check_output(
                ["/usr/bin/security", "find-generic-password", "-s", "Supabase CLI", "-w"],
                stderr=subprocess.DEVNULL, text=True, timeout=30,
            ).strip()
        except (OSError, subprocess.SubprocessError):
            raise SystemExit("The authorized Supabase CLI credential is unavailable") from None
    if not re.fullmatch(r"sbp_[a-zA-Z0-9_-]+", token):
        raise SystemExit("Invalid management credential format")
    opener = urllib.request.build_opener(NoRedirect())

    def api(path, sql=None):
        payload = None if sql is None else json.dumps({"query": sql, "read_only": True}).encode()
        request = urllib.request.Request(
            "https://api.supabase.com/v1/" + path, data=payload,
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        )
        try:
            with opener.open(request, timeout=20) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            raise SystemExit(f"Management API returned HTTP {exc.code} for {path}") from None

    base = "projects/" + REF
    project = api(base)
    org = api("organizations/" + ORG)
    if ((project.get("ref") or project.get("id")) != REF
        or project.get("organization_id") != ORG
        or org.get("name") != "chesscito-learn"
        or org.get("plan") != "free"):
        raise SystemExit("Project or plan did not match the authorized target")
    print(json.dumps({"project": REF, "plan": "free", "status": project["status"],
                      "region": project["region"]}), flush=True)
    auth = api(base + "/config/auth")
    print(json.dumps({key: auth.get(key) for key in (
        "external_anonymous_users_enabled", "security_manual_linking_enabled",
        "external_google_enabled", "security_captcha_enabled", "rate_limit_anonymous_users",
        "refresh_token_rotation_enabled", "security_refresh_token_reuse_interval",
    )} | {"android_redirect_allowlisted": r"com.chesscito.learn://auth/callback\?flow=*"
         in (auth.get("uri_allow_list") or "").split(",")}), flush=True)
    migration_path = base + "/database/migrations"
    listing = api(migration_path)
    if isinstance(listing, dict):
        listing = listing["migrations"]
    if {row["version"]: row["name"] for row in listing} != HISTORY:
        raise SystemExit("Hosted history changed. Review required before applying any migrations.")
    directory = Path(__file__).resolve().parent / "migrations"
    if {path.stem for path in directory.glob("*.sql")} != set(HISTORY.values()):
        raise SystemExit("Local migrations changed. Review required before applying any migrations.")
    for version, name in HISTORY.items():
        row = api(migration_path + "/" + version)
        statements = row.get("statements")
        local = (directory / (name + ".sql")).read_text()
        if not isinstance(statements, list) or len(statements) != 1 or statements[0].strip() != local.strip():
            raise SystemExit(f"Migration {version} SQL could not be verified. Manual review required.")
        print(json.dumps({"hosted": version, "local": name,
                          "sha256": hashlib.sha256(local.encode()).hexdigest()}), flush=True)

    def query(sql):
        return api(base + "/database/query", sql)
    schema = query("""
        select relname, relrowsecurity, relforcerowsecurity
        from pg_class join pg_namespace n on n.oid = relnamespace
        where n.nspname = 'public' and relkind = 'r' and relname like 'android_%'
        order by relname
    """)
    if {row["relname"] for row in schema} != TABLES or not all(
        row["relrowsecurity"] and row["relforcerowsecurity"] for row in schema
    ):
        raise SystemExit("Hosted tables or RLS do not match the approved schema")
    print(json.dumps(schema), flush=True)
    rpc = query("""
        select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
               has_function_privilege('authenticated', p.oid, 'EXECUTE') as owner_exec
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname in (
          'read_android_backup', 'sync_android_backup', 'delete_android_account'
        ) order by p.proname
    """)
    if len(rpc) != 3 or any(row["anon_exec"] or not row["owner_exec"] for row in rpc):
        raise SystemExit("Hosted RPC grants do not match the approved access")
    print(json.dumps(rpc), flush=True)
    if options.cli_workdir:
        options.cli_workdir.mkdir()
        mirror = options.cli_workdir / "supabase" / "migrations"
        mirror.mkdir(parents=True)
        for hosted, name in HISTORY.items():
            basename = hosted + "_" + name.split("_", 1)[1] + ".sql"
            (mirror / basename).write_bytes((directory / (name + ".sql")).read_bytes())
        assert {p.name.split("_", 1)[0] for p in mirror.glob("*.sql")} == set(HISTORY)
        print("Created verified CLI mirror with exactly the hosted version set.", flush=True)
    print("Verified history. No migration to reapply.", flush=True)
    print(json.dumps(query("""
      select pg_database_size(current_database()) as database_bytes,
             current_setting('max_connections')::int as max_connections,
             (select count(*) from pg_stat_activity where datname = current_database()) as visible_connections,
             (select json_agg(rel order by schema, name) from (
               select n.nspname as schema, c.relname as name,
                      pg_relation_size(c.oid) as heap_bytes, pg_indexes_size(c.oid) as index_bytes,
                      pg_total_relation_size(c.oid) as total_bytes,
                      pg_stat_get_live_tuples(c.oid) as estimated_live_rows
               from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where c.relkind = 'r' and (n.nspname = 'auth'
                   or (n.nspname = 'public' and c.relname like 'android_%'))
             ) rel) as tables
    """)), flush=True)


if __name__ == "__main__":
    main()
