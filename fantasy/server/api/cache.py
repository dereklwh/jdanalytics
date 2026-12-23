import unicodedata
import asyncio
import threading
import time
from typing import List, Dict, Any
from . import store

CACHE: List[Dict] = []
# O(1) lookup index by player id, kept in sync with CACHE via set_cache().
CACHE_BY_ID: Dict[Any, Dict] = {}
REFRESH_SECONDS = 600  # 10m
REFRESH_STATE: Dict[str, Any] = {
    "last_attempt_at": None,
    "last_success_at": None,
    "last_error_at": None,
    "last_error": None,
    "consecutive_failures": 0,
}

# ---------------------------------------------------------------------------
# Generic TTL cache — stores {key: (data, timestamp)}
# ---------------------------------------------------------------------------
_timed_cache: Dict[str, tuple] = {}
TTL_SECONDS = 600  # 10 min, same as player cache
# Keys include request values (seasons, ids), so the size has to be capped.
MAX_ENTRIES = 256
_timed_lock = threading.Lock()


def timed_get(key: str, ttl: float = TTL_SECONDS) -> Any | None:
    """Return cached value if present and fresh, else None."""
    entry = _timed_cache.get(key)
    if entry is None:
        return None
    data, ts = entry
    if time.monotonic() - ts > ttl:
        _timed_cache.pop(key, None)
        return None
    return data


def timed_set(key: str, data: Any) -> None:
    with _timed_lock:
        _timed_cache.pop(key, None)
        while len(_timed_cache) >= MAX_ENTRIES:
            _timed_cache.pop(next(iter(_timed_cache)), None)
        _timed_cache[key] = (data, time.monotonic())


def get_refresh_state() -> Dict[str, Any]:
    return dict(REFRESH_STATE)

SELECT = '''
"Player ID", first_name, "Last Name", Headshot, "Games Played", Goals, Assists, Points, Position, "Team Abbreviation"
'''


def current_team(abbrevs):
    """NHL lists a traded player's teams oldest-first ("MIN,VAN"); keep the latest."""
    if not abbrevs:
        return abbrevs
    return str(abbrevs).split(",")[-1].strip() or None

def _fold(text) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", str(text or "")) if not unicodedata.combining(c)).lower()


def name_matches(query, first_name, last_name) -> bool:
    """Every word of the query appears in the player's full name, ignoring case and accents."""
    full = _fold(f"{first_name or ''} {last_name or ''}")
    return all(word in full for word in _fold(query).split())


# Small bases make huge, meaningless swings (1 point -> 10 points is +900%).
MIN_PACE_GP = 10
MIN_PREV_GP = 20
MIN_PREV_TOTAL = 10


def points_pace_change(gp, points, prev_gp, prev_points):
    """% change in points per game vs last season; None when either sample is too small to compare."""
    gp, points, prev_gp, prev_points = (float(v or 0) for v in (gp, points, prev_gp, prev_points))
    if gp < MIN_PACE_GP or prev_gp < MIN_PREV_GP or prev_points < MIN_PREV_TOTAL:
        return None
    before = prev_points / prev_gp
    return round((points / gp - before) / before * 100, 1)

def normalize(r: dict) -> dict:
    return {
        "id": r["Player ID"],
        "Player ID": r["Player ID"],
        "firstName": r["first_name"],
        "lastName": r["Last Name"],
        "headshot": r.get("Headshot"),
        "gamesPlayed": r.get("Games Played"),
        "goals": r.get("Goals"),
        "assists": r.get("Assists"),
        "points": r.get("Points"),
        "position": r.get("Position"),
        "teamAbbr": current_team(r.get("Team Abbreviation")),
    }


def _latest_teams() -> Dict[int, str]:
    stats = [
        row
        for table in ("player_season_stats", "goalie_season_stats")
        for row in store.rows(table, "player_id, season_id, team_abbrev")
    ]
    # Oldest season first, so the latest team wins.
    stats.sort(key=lambda r: int(r.get("season_id") or 0))
    return {r["player_id"]: current_team(r["team_abbrev"]) for r in stats if r.get("team_abbrev")}


def build_career_players() -> List[Dict[str, Any]]:
    """Per player: true NHL totals from players.career where filled, else the legacy test_database row.

    Stored season stats are never summed; two seasons are not a career.
    """
    filled = [
        r for r in store.rows("players")
        if ((r.get("career") or {}).get("totals") or {}).get("games_played") is not None
    ]
    try:
        legacy = store.rows("test_database", SELECT)
    except store.TableMissing:
        # Snapshots don't carry it.
        if not filled:
            raise
        legacy = []

    players = {r["Player ID"]: normalize(r) for r in legacy}
    teams = _latest_teams() if filled else {}
    for row in filled:
        totals = row["career"]["totals"]
        player_id = row["player_id"]
        players[player_id] = {
            "id": player_id,
            "Player ID": player_id,
            "firstName": row.get("first_name") or "",
            "lastName": row.get("last_name") or "",
            "headshot": row.get("headshot"),
            "position": row.get("position"),
            "teamAbbr": teams.get(player_id) or players.get(player_id, {}).get("teamAbbr"),
            "gamesPlayed": totals.get("games_played"),
            "goals": totals.get("goals"),
            "assists": totals.get("assists"),
            "points": totals.get("points"),
        }
    return list(players.values())

def set_cache( data: List[Dict] ):
    CACHE.clear()
    CACHE.extend(data)
    CACHE_BY_ID.clear()
    for player in CACHE:
        CACHE_BY_ID[player.get("id")] = player

async def refresh_once():
    REFRESH_STATE["last_attempt_at"] = time.time()
    try:
        data = build_career_players()
        set_cache(data)
        print(len(CACHE), "players cached")
    except Exception as e:
        REFRESH_STATE["last_error_at"] = time.time()
        REFRESH_STATE["last_error"] = str(e)
        REFRESH_STATE["consecutive_failures"] += 1
        raise

    REFRESH_STATE["last_success_at"] = time.time()
    REFRESH_STATE["last_error"] = None
    REFRESH_STATE["consecutive_failures"] = 0

async def refresher_loop():
    while True:
        try:
            await refresh_once()
        except Exception as e:
            print("refresh error:", e)
        await asyncio.sleep(REFRESH_SECONDS)
