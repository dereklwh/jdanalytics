"""Where the pipeline reads and writes tables: Supabase, or JSON snapshot files."""
import json
import os
import time
from base64 import urlsafe_b64decode
from collections import defaultdict
from pathlib import Path

import httpx
from postgrest.exceptions import APIError

KEYS = {
    "seasons": ("season_id",),
    "team_stats": ("team_id", "season_id"),
    "players": ("player_id",),
    "player_season_stats": ("player_id", "season_id"),
    "goalie_season_stats": ("player_id", "season_id"),
    "player_game_stats": ("player_id", "game_id"),
    "goalie_game_stats": ("player_id", "game_id"),
    "games": ("game_id",),
    "shots": ("game_id", "event_id"),
    "player_game_metrics": ("player_id", "game_id"),
    "player_edge": ("player_id", "season_id"),
    "player_metrics": ("player_id", "season_id"),
    "team_metrics": ("team_abbrev", "season_id"),
    "model_meta": ("key",),
}
GAME_ID_ONLY = {"player_game_stats", "goalie_game_stats"}  # no season column


def game_id_range(season_id: int) -> tuple[int, int]:
    start = season_id // 10000
    return start * 1_000_000, (start + 1) * 1_000_000


def key_of(table: str, row: dict) -> tuple:
    return tuple(row[column] for column in KEYS[table])


def changed(table: str, rows: list[dict], stored: list[dict]) -> list[dict]:
    """The rows that are new or differ from what's stored."""
    old = {key_of(table, row): row for row in stored}
    return [
        row for row in rows
        if any(old.get(key_of(table, row), {}).get(column, ...) != value for column, value in row.items())
    ]


class Staged:
    """Reads go to the store; writes wait until everything has been fetched and checked."""

    def __init__(self, store):
        self.store, self.writes = store, []

    def read(self, table, season_id=None):
        return self.store.read(table, season_id)

    def upsert(self, table, rows):
        self.writes.append(("upsert", table, rows))

    def delete(self, table, rows):
        self.writes.append(("delete", table, rows))

    def commit(self):
        for operation, table, rows in self.writes:
            if rows:
                getattr(self.store, operation)(table, rows)


class SnapshotStore:
    def __init__(self, directory):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True)
        self._tables = {}

    def check(self):
        pass

    def _table(self, table):
        if table not in self._tables:
            file = self.directory / f"{table}.json"
            rows = json.loads(file.read_text()) if file.exists() else []
            self._tables[table] = {key_of(table, row): row for row in rows}
        return self._tables[table]

    def _save(self, table):
        rows = [self._tables[table][key] for key in sorted(self._tables[table])]
        partial = self.directory / f"{table}.json.tmp"
        partial.write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False))
        partial.replace(self.directory / f"{table}.json")  # readers never see a half-written file

    def read(self, table, season_id=None) -> list[dict]:
        rows = self._table(table).values()
        if season_id is None:
            return [dict(row) for row in rows]
        if table in GAME_ID_ONLY:
            low, high = game_id_range(season_id)
            return [dict(row) for row in rows if low <= row["game_id"] < high]
        return [dict(row) for row in rows if row["season_id"] == season_id]

    def upsert(self, table, rows):
        stored = self._table(table)
        for row in rows:
            stored[key_of(table, row)] = {**stored.get(key_of(table, row), {}), **row}
        self._save(table)

    def delete(self, table, rows):
        stored = self._table(table)
        for row in rows:
            stored.pop(key_of(table, row), None)
        self._save(table)


def key_role(key: str) -> str:
    """"service", "anon" or "unknown", from the key alone. Never log the key."""
    if key.startswith("sb_secret_"):
        return "service"
    if key.startswith("sb_publishable_"):
        return "anon"
    try:
        payload = key.split(".")[1]
        role = json.loads(urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))["role"]
    except (IndexError, ValueError, KeyError, TypeError):
        return "unknown"
    return {"service_role": "service", "anon": "anon"}.get(role, "unknown")


def transient(error: Exception) -> bool:
    """A dropped connection or a server-side failure, which the same request may survive next time."""
    if isinstance(error, httpx.TransportError):
        return True
    if not isinstance(error, APIError):
        return False
    # `code` is the HTTP status when the body wasn't PostgREST's own, else a PostgREST or Postgres code.
    code = str(error.code)
    if len(code) == 3:
        return code.startswith("5")
    return code.startswith("PGRST00") or (len(code) == 5 and code[:2] in ("08", "40", "53", "57", "58"))


class SupabaseStore:
    ATTEMPTS = 5
    PAGE = 1000
    BATCH = 500
    IGNORED = ("id", "created_at", "updated_at")

    def __init__(self, url=None, key=None):
        url, key = url or os.getenv("SUPABASE_URL"), key or os.getenv("SUPABASE_KEY")
        if not url or not key:
            raise SystemExit("Missing SUPABASE_URL or SUPABASE_KEY. Set them in the environment or data/.env.")
        if key_role(key) == "anon":
            raise SystemExit(
                "SUPABASE_KEY is the anon key, which row-level security blocks from writing. "
                "Use the service role key (data/.env locally, the SUPABASE_KEY secret in GitHub)."
            )
        from supabase import create_client

        self.client = create_client(url, key)

    def _execute(self, query):
        """Every request here reads, upserts or deletes by key, so repeating one is safe."""
        for attempt in range(self.ATTEMPTS):
            try:
                return query.execute()
            except Exception as error:
                if attempt == self.ATTEMPTS - 1 or not transient(error):
                    raise
                time.sleep(2 ** attempt)

    def check(self):
        """Fail before hours of scraping: every table must exist and the key must be able to write."""
        for table, keys in KEYS.items():
            try:
                self._execute(self.client.table(table).select(",".join(keys)).limit(1))
            except Exception as error:
                raise SystemExit(
                    f"Table '{table}' is missing or unreadable. Run the files in data/migrations first."
                ) from error
        try:
            self.upsert("model_meta", [{"key": "write_check", "data": {}}])
        except Exception as error:
            raise SystemExit(
                "SUPABASE_KEY can read but not write (row-level security). Use the service role key."
            ) from error

    def read(self, table, season_id=None) -> list[dict]:
        rows = []
        while True:
            query = self.client.table(table).select("*")
            if season_id is not None:
                if table in GAME_ID_ONLY:
                    low, high = game_id_range(season_id)
                    query = query.gte("game_id", low).lt("game_id", high)
                else:
                    query = query.eq("season_id", season_id)
            for column in KEYS[table]:
                query = query.order(column)
            page = self._execute(query.range(len(rows), len(rows) + self.PAGE - 1)).data
            rows.extend(page)
            if len(page) < self.PAGE:
                return [{k: v for k, v in row.items() if k not in self.IGNORED} for row in rows]

    def upsert(self, table, rows):
        for start in range(0, len(rows), self.BATCH):
            self._execute(self.client.table(table).upsert(
                rows[start:start + self.BATCH], on_conflict=",".join(KEYS[table])
            ))

    def delete(self, table, rows):
        """Delete exactly these rows, matched on the table's key."""
        *leading, last = KEYS[table]
        groups = defaultdict(list)
        for row in rows:
            groups[tuple(row[column] for column in leading)].append(row[last])
        for prefix, values in groups.items():
            for start in range(0, len(values), 100):
                query = self.client.table(table).delete()
                for column, value in zip(leading, prefix):
                    query = query.eq(column, value)
                self._execute(query.in_(last, values[start:start + 100]))
