"""Read-only data access: Supabase, or <table>.json files when ANALYTICS_SNAPSHOT_DIR is set."""
import json
import logging
import os
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from postgrest.exceptions import APIError

from .supa import supa, fetch_all

PRIMARY_KEYS = {
    "players": ("player_id",),
    "player_season_stats": ("player_id", "season_id"),
    "goalie_season_stats": ("player_id", "season_id"),
    "player_game_stats": ("player_id", "game_id"),
    "goalie_game_stats": ("player_id", "game_id"),
    "team_stats": ("team_id", "season_id"),
    "games": ("game_id",),
    "shots": ("game_id", "event_id"),
    "player_game_metrics": ("player_id", "game_id"),
    "player_metrics": ("player_id", "season_id"),
    "team_metrics": ("team_abbrev", "season_id"),
    "model_meta": ("key",),
}

logger = logging.getLogger(__name__)

# Table or column not there yet (an older `games` table has different columns), or no grant on it.
MISSING_CODES = {"PGRST204", "PGRST205", "42P01", "42703", "42501"}


class TableMissing(Exception):
    def __init__(self, table: str):
        super().__init__(table)
        self.table = table


@lru_cache(maxsize=1)
def _client():
    return supa()


@lru_cache(maxsize=16)
def _read_snapshot(path: str, mtime: float) -> List[Dict]:
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def rows(table: str, columns: str = "*", eq: Optional[Dict[str, Any]] = None,
         gte: Optional[Dict[str, Any]] = None, order: tuple = (), limit: Optional[int] = None) -> List[Dict]:
    """Matching rows. `order` is ((column, descending), ...). Without `limit`, every page is fetched."""
    eq, gte = eq or {}, gte or {}
    snapshot = os.getenv("ANALYTICS_SNAPSHOT_DIR")
    if snapshot:
        path = Path(snapshot) / f"{table}.json"
        if not path.is_file():
            raise TableMissing(table)
        found = [
            r for r in _read_snapshot(str(path), path.stat().st_mtime)
            if all(r.get(k) == v for k, v in eq.items())
            and all(r.get(k) is not None and r.get(k) >= v for k, v in gte.items())
        ]
        for column, desc in reversed(order):
            found.sort(key=lambda r: (r.get(column) is not None, r.get(column)), reverse=desc)
        return found[:limit] if limit else found

    def query():
        builder = _client().table(table).select(columns)
        for column, value in eq.items():
            builder = builder.eq(column, value)
        for column, value in gte.items():
            builder = builder.gte(column, value)
        ordered = [column for column, _ in order]
        for column, desc in order:
            builder = builder.order(column, desc=desc)
        # Range paging is only stable over a unique ordering.
        for column in PRIMARY_KEYS.get(table, ()):
            if column not in ordered:
                builder = builder.order(column)
        return builder

    try:
        if limit:
            return query().limit(limit).execute().data or []
        return fetch_all(query)
    except APIError as error:
        if error.code in MISSING_CODES:
            logger.warning("table %s unavailable: %s %s", table, error.code, error.message)
            raise TableMissing(table) from error
        raise


def rows_or_empty(table: str, **kwargs) -> List[Dict]:
    try:
        return rows(table, **kwargs)
    except TableMissing:
        return []


def latest_season(*tables: str) -> int:
    latest = 0
    for table in tables:
        found = rows(table, columns="season_id", order=(("season_id", True),), limit=1)
        if found:
            latest = max(latest, int(found[0]["season_id"] or 0))
    return latest
