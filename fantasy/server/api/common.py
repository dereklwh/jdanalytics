"""Lookups shared by the routers. Season-wide reads are held in the 10 minute cache."""
from typing import Any, Callable, Dict, List, Optional

from fastapi import Query

from . import store
from .cache import current_team, timed_get, timed_set

# Data refreshes at most once per pipeline run (daily), so allow clients and the
# CDN to cache list/standings responses for the same TTL as the in-memory cache.
LIST_CACHE_CONTROL = "public, max-age=600, stale-while-revalidate=600"
FINISHED = {"OFF", "FINAL"}
SEASON_QUERY = Query(default=None, ge=20000000, le=21000000)


def num(value: Any) -> float:
    if value is None:
        return 0.0
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def optional(value: Any) -> Optional[float]:
    """Like num, but an unknown stays unknown."""
    return None if value is None else num(value)


def cached(key: str, build: Callable[[], Any]) -> Any:
    value = timed_get(key)
    if value is None:
        value = build()
        # Empty results aren't kept, so arbitrary ids and seasons can't grow the cache.
        if value:
            timed_set(key, value)
    return value


def latest_season(table: str) -> int:
    return cached(f"latest:{table}", lambda: store.latest_season(table))


def season_rows(table: str, season_id: int) -> List[Dict]:
    return cached(f"{table}:{season_id}", lambda: store.rows(table, eq={"season_id": season_id}))


def players_index() -> Dict[int, Dict]:
    # Career histories are read per player; holding all of them would waste memory.
    return cached("players_index", lambda: {
        r["player_id"]: {k: v for k, v in r.items() if k != "career"} for r in store.rows("players")
    })


def season_stats(season_id: int) -> Dict[int, Dict]:
    """Official totals per player; a goalie's goalie row wins."""
    def build():
        found: Dict[int, Dict] = {}
        for table in ("player_season_stats", "goalie_season_stats"):
            for row in store.rows(table, eq={"season_id": season_id}):
                found[row["player_id"]] = row
        return found

    return cached(f"season_stats:{season_id}", build)


def position_group(position: Optional[str]) -> Optional[str]:
    if not position:
        return None
    position = position.upper()
    return position if position in ("D", "G") else "F"


def player_ref(player_id: int, team: Optional[str] = None, group: Optional[str] = None) -> Dict[str, Any]:
    row = players_index().get(player_id) or {}
    name = f"{row.get('first_name') or ''} {row.get('last_name') or ''}".strip()
    position = row.get("position") or ("G" if group == "G" else None)
    return {
        "id": player_id,
        "name": name or None,
        "team": current_team(team),
        "position": position,
        "position_group": group or position_group(position),
        "headshot": row.get("headshot"),
    }


def is_final(game: Dict) -> bool:
    return game.get("state") in FINISHED and game.get("home_score") is not None and game.get("away_score") is not None


def season_games(season_id: int) -> List[Dict]:
    """A season's games in date order."""
    return sorted(season_rows("games", season_id), key=lambda g: (str(g["game_date"]), g["game_id"]))


def team_side(game: Dict, abbrev: str) -> Dict[str, Any]:
    """A finished game seen from one team."""
    home = game["home_abbrev"] == abbrev
    mine, theirs = ("home", "away") if home else ("away", "home")
    gf, ga = game[f"{mine}_score"], game[f"{theirs}_score"]
    if gf > ga:
        result = "W"
    else:
        result = "OTL" if game.get("last_period_type") in ("OT", "SO") else "L"
    return {
        "game_id": game["game_id"],
        "date": game["game_date"],
        "opponent": game[f"{theirs}_abbrev"],
        "home": home,
        "gf": gf,
        "ga": ga,
        # Without the goal the NHL adds for winning a shootout, matching goals per game.
        "gf_play": gf - (game.get("last_period_type") == "SO" and gf > ga),
        "ga_play": ga - (game.get("last_period_type") == "SO" and ga > gf),
        "xgf": (game.get(f"{mine}_stats") or {}).get("xg"),
        "xga": (game.get(f"{theirs}_stats") or {}).get("xg"),
        "result": result,
    }


def team_results(games: List[Dict]) -> Dict[str, List[Dict]]:
    """{abbrev: finished games, oldest first}."""
    found: Dict[str, List[Dict]] = {}
    for game in games:
        if not is_final(game):
            continue
        for abbrev in (game["home_abbrev"], game["away_abbrev"]):
            found.setdefault(abbrev, []).append(team_side(game, abbrev))
    return found


def xgf_share(games: List[Dict]) -> Optional[float]:
    measured = [g for g in games if g["xgf"] is not None and g["xga"] is not None]
    total = sum(g["xgf"] + g["xga"] for g in measured)
    if not total:
        return None
    return round(sum(g["xgf"] for g in measured) / total, 4)
