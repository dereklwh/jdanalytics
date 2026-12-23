"""Team list, standings and the team page."""
import json
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, HTTPException, Path, Response
from postgrest.exceptions import APIError

from .. import metrics, store
from ..cache import CACHE, current_team, timed_get, timed_set
from ..common import (
    LIST_CACHE_CONTROL,
    SEASON_QUERY,
    is_final,
    latest_season,
    player_ref,
    season_games,
    season_rows,
    team_results,
    xgf_share,
)
from ..nhl_teams import TEAM_NAMES, abbrev_for_name

router = APIRouter()
logger = logging.getLogger(__name__)

ABBREV = Path(pattern="^[A-Za-z]{3}$")
TREND_WINDOW = 10
TREND_MIN_GAMES = 5
# A response whose extras failed to load is only held this long.
DEGRADED_TTL = 60


@router.get("/teams")
def teams(response: Response) -> Dict[str, Any]:
    """Return unique team abbreviations from both career and season stats data."""
    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    cached = timed_get("teams")
    if cached is not None:
        return cached
    season_id = store.latest_season("player_season_stats", "goalie_season_stats")
    team_set = set()
    for p in CACHE:
        abbr = p.get("teamAbbr")
        if abbr:
            team_set.add(abbr)
    if season_id:
        for table in ("player_season_stats", "goalie_season_stats"):
            for row in store.rows(table, "player_id, team_abbrev", eq={"season_id": season_id}):
                abbr = current_team(row.get("team_abbrev"))
                if abbr:
                    team_set.add(abbr)
    result = {"teams": sorted(team_set)}
    timed_set("teams", result)
    return result


def _standings_extras(season_id: int) -> tuple:
    """(team_metrics values, rolling xG share by abbrev, whether a read failed)."""
    failed = False

    def read(name, build):
        nonlocal failed
        try:
            return build()
        except store.TableMissing:
            return {}
        except (APIError, httpx.HTTPError) as error:
            logger.warning("standings without %s: %r", name, error)
            failed = True
            return {}

    values = read("team_metrics", lambda: {
        r["team_abbrev"]: r.get("values") or {} for r in season_rows("team_metrics", season_id)
    })
    results = read("games", lambda: team_results(season_games(season_id)))
    trends = {}
    for abbrev, games in results.items():
        points = []
        for end in range(TREND_MIN_GAMES, len(games) + 1):
            share = xgf_share(games[max(0, end - TREND_WINDOW):end])
            if share is not None:
                points.append({"date": games[end - 1]["date"], "xgf_pct": share})
        trends[abbrev] = points
    return values, trends, failed


@router.get("/standings")
def standings(response: Response) -> Dict[str, Any]:
    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    cached = timed_get("standings")
    if cached is not None:
        return cached
    degraded_control = f"public, max-age={DEGRADED_TTL}"
    cached = timed_get("standings:degraded", DEGRADED_TTL)
    if cached is not None:
        response.headers["Cache-Control"] = degraded_control
        return cached
    season_id = store.latest_season("team_stats")
    if not season_id:
        result = {"standings": []}
        timed_set("standings", result)
        return result
    found = store.rows("team_stats", eq={"season_id": season_id}, order=(("points", True), ("goals_for", True)))
    values, trends, failed = _standings_extras(season_id)
    enriched = []
    for row in found:
        abbrev = abbrev_for_name(row.get("team_full_name"))
        mine = values.get(abbrev) or {}
        enriched.append({
            **row,
            "team_abbrev": abbrev,
            "metrics": {key: mine.get(key) for key in ("xgf_pct", "gax", "gsax")},
            "trend": trends.get(abbrev, []),
        })
    result = {"standings": enriched}
    if failed:
        response.headers["Cache-Control"] = degraded_control
    timed_set("standings:degraded" if failed else "standings", result)
    return result


def _team_name(abbr: str) -> tuple:
    abbrev = abbr.upper()
    if abbrev not in TEAM_NAMES:
        raise HTTPException(status_code=404, detail="Team not found")
    return abbrev, TEAM_NAMES[abbrev]


def official_records(season_id: int) -> Dict[str, Dict]:
    """Standings rows by abbrev; empty when there are none to read."""
    try:
        found = season_rows("team_stats", season_id)
    except store.TableMissing:
        return {}
    return {abbrev_for_name(r.get("team_full_name")): r for r in found}


def team_record(row: Optional[Dict], games: List[Dict], season_known: bool = True) -> Dict[str, Any]:
    """Official standings row, else counted from finished games (nulls for a season we know nothing of)."""
    keys = ("wins", "losses", "ot_losses", "points")
    if row:
        return {key: row.get(key) for key in keys}
    if not season_known:
        return dict.fromkeys(keys)
    wins = sum(1 for g in games if g["result"] == "W")
    ot_losses = sum(1 for g in games if g["result"] == "OTL")
    return dict(zip(keys, (wins, len(games) - wins - ot_losses, ot_losses, 2 * wins + ot_losses)))


def _drivers(abbrev: str, season_id: int) -> List[Dict[str, Any]]:
    """What each player did in this team's games, so a traded player's other stops don't count."""
    totals: Dict[int, Dict[str, Any]] = {}
    rows = store.rows("player_game_metrics", eq={"team_abbrev": abbrev, "season_id": season_id})
    for row in rows:
        player = totals.setdefault(row["player_id"], {"games": 0, "role": row.get("role"), "sums": {}})
        player["games"] += 1
        for key in ("goals", "points", "xg", "gsax"):
            if row.get(key) is not None:
                player["sums"][key] = player["sums"].get(key, 0) + row[key]

    drivers = []
    for player_id, player in totals.items():
        sums = player["sums"]
        goalie = player["role"] == "goalie"
        xg = None if goalie else sums.get("xg")
        drivers.append({
            **player_ref(player_id, abbrev, "G" if goalie else None),
            "games_played": player["games"],
            "xg": None if xg is None else round(xg, 2),
            "gax": None if xg is None else round(sums.get("goals", 0) - xg, 2),
            "points": sums.get("points"),
            "gsax": round(sums["gsax"], 2) if goalie and "gsax" in sums else None,
        })
    return sorted(drivers, key=lambda d: (-(d["points"] or 0), d["id"]))


@router.get("/teams/{abbr}")
def team(response: Response, abbr: str = ABBREV, season: Optional[int] = SEASON_QUERY) -> Dict[str, Any]:
    abbrev, name = _team_name(abbr)
    season_id = season or latest_season("team_metrics")
    league = season_rows("team_metrics", season_id)
    mine = next((r for r in league if r["team_abbrev"] == abbrev), {})
    values, ranks = mine.get("values") or {}, mine.get("ranks") or {}

    def average(metric_id):
        found = [v for r in league if (v := (r.get("values") or {}).get(metric_id)) is not None]
        return round(sum(found) / len(found), 4) if found else None

    games = season_games(season_id)
    results = team_results(games).get(abbrev, [])
    today = datetime.now(ZoneInfo("America/New_York")).date().isoformat()
    upcoming = [
        g for g in games
        if abbrev in (g["home_abbrev"], g["away_abbrev"]) and not is_final(g) and str(g["game_date"]) >= today
    ]

    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    return {
        "team": {"abbrev": abbrev, "name": name},
        "season_id": season_id,
        "record": team_record(official_records(season_id).get(abbrev), results, bool(games)),
        "metrics": [
            {
                "id": meta["id"], "value": values.get(meta["id"]),
                "rank": ranks.get(meta["id"]), "league_avg": average(meta["id"]),
            }
            for meta in metrics.TEAM
        ],
        "games": results,
        "drivers": _drivers(abbrev, season_id),
        "schedule": [
            {
                "game_id": g["game_id"], "date": g["game_date"], "start_time_utc": g.get("start_time_utc"),
                "opponent": g["away_abbrev"] if g["home_abbrev"] == abbrev else g["home_abbrev"],
                "home": g["home_abbrev"] == abbrev,
            }
            for g in upcoming[:5]
        ],
    }


@router.get("/teams/{abbr}/shots")
def team_shots(abbr: str = ABBREV, season: Optional[int] = SEASON_QUERY) -> Response:
    abbrev, _ = _team_name(abbr)
    season_id = season or latest_season("team_metrics")
    key = f"team_shots:{abbrev}:{season_id}"
    body = timed_get(key)
    if body is None:
        def shots(column):
            found = store.rows(
                "shots", "game_id, event_id, x, y, result, strength, xg",
                eq={column: abbrev, "season_id": season_id},
            )
            return [{name: s.get(name) for name in ("x", "y", "result", "strength", "xg")} for s in found]

        payload = {"season_id": season_id, "for": shots("team_abbrev"), "against": shots("opponent_abbrev")}
        # Held as encoded JSON: a fraction of the memory of the row dicts.
        body = json.dumps(payload, separators=(",", ":")).encode()
        if payload["for"] or payload["against"]:
            timed_set(key, body)
    return Response(body, media_type="application/json", headers={"Cache-Control": LIST_CACHE_CONTROL})
