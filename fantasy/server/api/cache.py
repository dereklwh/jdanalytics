import unicodedata
import asyncio
import time
from typing import List, Dict, Any
from .supa import supa, fetch_all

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


def timed_get(key: str) -> Any | None:
    """Return cached value if present and fresh, else None."""
    entry = _timed_cache.get(key)
    if entry is None:
        return None
    data, ts = entry
    if time.monotonic() - ts > TTL_SECONDS:
        del _timed_cache[key]
        return None
    return data


def timed_set(key: str, data: Any) -> None:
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

def set_cache( data: List[Dict] ):
    CACHE.clear()
    CACHE.extend(data)
    CACHE_BY_ID.clear()
    for player in CACHE:
        CACHE_BY_ID[player.get("id")] = player

async def refresh_once():
    REFRESH_STATE["last_attempt_at"] = time.time()
    client = supa()
    try:
        data = fetch_all(lambda: client.table("test_database").select(SELECT))
        print(f"Fetched {len(data)} players from database")
        set_cache([normalize(r) for r in data])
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
