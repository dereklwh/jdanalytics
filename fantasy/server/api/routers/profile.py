"""Analytics views of one player: profile and shot map."""
from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException, Path, Response

from .. import metrics, store
from ..cache import timed_get, timed_set
from ..common import (
    LIST_CACHE_CONTROL,
    SEASON_QUERY,
    latest_season,
    player_ref,
    players_index,
    position_group,
    season_rows,
)

router = APIRouter()

PLAYER_ID = Path(ge=1, le=99999999)
BIO_FIELDS = (
    "birth_date", "birth_city", "birth_country", "height_cm", "weight_kg", "shoots_catches",
    "draft_year", "draft_round", "draft_overall_pick",
)
TOTAL_FIELDS = (
    "goals", "assists", "points", "plus_minus", "shots", "wins", "losses", "ot_losses", "shutouts",
)
GROUP_NAMES = {"F": "forwards", "D": "defence", "G": "goalies"}
# Gaps smaller than this are ordinary shooting and goaltending noise.
CLEAR_GAX = 4
CLEAR_GSAX = 5
TOP_PERCENTILE = 90
STANDOUT_METRICS = (
    ("points_60", "{:.2f} points per 60 minutes"),
    ("xg_60", "{:.2f} expected goals per 60 minutes"),
    ("hd_60", "{:.2f} high-danger attempts per 60 minutes"),
    ("max_speed", "a top speed of {:.1f} mph"),
)


def _player(player_id: int) -> Dict:
    row = players_index().get(player_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Player not found")
    return row


def _player_season(player_id: int, row: Dict, season: Optional[int]) -> tuple:
    """(season_id, seasons with metrics, metrics row, position group), defaulting to the player's latest season."""
    stored = store.rows("player_metrics", "season_id, player_id", eq={"player_id": player_id})
    seasons = sorted((r["season_id"] for r in stored), reverse=True)
    season_id = season or (seasons[0] if seasons else latest_season("player_metrics"))
    found = store.rows("player_metrics", eq={"player_id": player_id, "season_id": season_id}, limit=1)
    mine = found[0] if found else {}
    return season_id, seasons, mine, mine.get("position_group") or position_group(row.get("position"))


def _group_averages(season_id: int, group: str) -> Dict[str, Any]:
    key = f"group_averages:{season_id}:{group}"
    held = timed_get(key)
    if held is not None:
        return held
    peers = [
        r for r in season_rows("player_metrics", season_id)
        if r.get("qualified") and r.get("position_group") == group
    ]
    averages = {}
    for meta in metrics.GOALIE if group == "G" else metrics.SKATER:
        found = [v for r in peers if (v := (r.get("values") or {}).get(meta["id"])) is not None]
        averages[meta["id"]] = round(sum(found) / len(found), 4) if found else None
    result = {"size": len(peers), "averages": averages}
    # Nothing is held for seasons without peers.
    if peers:
        timed_set(key, result)
    return result


def insight(group: Optional[str], qualified: bool, values: Dict, percentiles: Dict,
            past: bool = False) -> Optional[str]:
    """One plain sentence about the clearest signal, or None."""
    if not qualified:
        return None
    if group == "G":
        gsax = values.get("gsax")
        if gsax is not None and abs(gsax) >= CLEAR_GSAX:
            direction = "fewer" if gsax > 0 else "more"
            would = "would have" if past else "would"
            return f"Allowed {round(abs(gsax))} {direction} goals than a typical goalie {would} on the same shots."
        return None
    gax = values.get("gax")
    if gax is not None and abs(gax) >= CLEAR_GAX:
        direction = "more" if gax > 0 else "fewer"
        verb, suggest = ("Scored", "suggested") if past else ("Scoring", "suggest")
        return f"{verb} {round(abs(gax))} {direction} goals than the chances {suggest}."
    best = max(
        (m for m in STANDOUT_METRICS if values.get(m[0]) is not None),
        key=lambda m: percentiles.get(m[0]) or 0,
        default=None,
    )
    if best is None or (percentiles.get(best[0]) or 0) < TOP_PERCENTILE:
        return None
    share = min(percentiles[best[0]], 99)
    return (f"{'Posted' if past else 'Posting'} {best[1].format(values[best[0]])}, better than {share}% of qualified "
            f"{GROUP_NAMES.get(group, 'skaters')}.")


def _season_totals(player_id: int, season_id: int, is_goalie: bool) -> Dict:
    table = "goalie_season_stats" if is_goalie else "player_season_stats"
    found = store.rows(table, eq={"player_id": player_id, "season_id": season_id}, limit=1)
    return found[0] if found else {}


@router.get("/players/{player_id}/profile")
def profile(response: Response, player_id: int = PLAYER_ID, season: Optional[int] = SEASON_QUERY) -> Dict[str, Any]:
    row = _player(player_id)
    season_id, seasons, mine, group = _player_season(player_id, row, season)
    is_goalie = group == "G"
    values = mine.get("values") or {}
    percentiles = mine.get("percentiles") or {}
    qualified = bool(mine.get("qualified"))
    peers = _group_averages(season_id, group) if group else {"size": 0, "averages": {}}

    totals_row = _season_totals(player_id, season_id, is_goalie)
    stored = store.rows("players", eq={"player_id": player_id}, limit=1)
    team = mine.get("team_abbrev") or totals_row.get("team_abbrev")
    games = store.rows(
        "player_game_metrics",
        eq={"player_id": player_id, "season_id": season_id},
        order=(("game_date", False),),
    )

    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    return {
        "player": {
            **player_ref(player_id, team, group),
            **{field: row.get(field) for field in BIO_FIELDS},
        },
        "season_id": season_id,
        "seasons": seasons,
        "is_goalie": is_goalie,
        "games_played": mine.get("games_played", 0),
        "toi_seconds": mine.get("toi_seconds", 0),
        "qualified": qualified,
        "group_size": peers["size"],
        "totals": {field: totals_row.get(field) for field in TOTAL_FIELDS},
        "metrics": [
            {
                "id": meta["id"],
                "value": values.get(meta["id"]),
                "percentile": percentiles.get(meta["id"]),
                "group_avg": peers["averages"].get(meta["id"]),
            }
            for meta in (metrics.GOALIE if is_goalie else metrics.SKATER)
        ],
        "insight": insight(group, qualified, values, percentiles,
                           past=season_id < latest_season("player_metrics")),
        "games": games,
        "career": (stored[0].get("career") if stored else None) or None,
    }


@router.get("/players/{player_id}/shots")
def player_shots(response: Response, player_id: int = PLAYER_ID, season: Optional[int] = SEASON_QUERY) -> Dict[str, Any]:
    row = _player(player_id)
    season_id, _, mine, group = _player_season(player_id, row, season)
    role = "goalie" if group == "G" else "shooter"
    shots = store.rows(
        "shots",
        eq={f"{role}_id": player_id, "season_id": season_id},
        order=(("game_date", False), ("game_id", False), ("event_id", False)),
    )
    # Play-by-play can land before a game's stat rows; keep the map in step with the game log.
    logged = {
        g["game_id"] for g in store.rows(
            "player_game_metrics", "game_id, player_id", eq={"player_id": player_id, "season_id": season_id})
    }
    shots = [s for s in shots if s["game_id"] in logged]

    density = None
    if group in ("F", "D"):
        key = f"league_shot_density:{season_id}:{group}"
        stored = store.rows("model_meta", eq={"key": key}, limit=1)
        density = stored[0]["data"] if stored else None

    toi = mine.get("toi_seconds")
    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    return {
        "season_id": season_id,
        "role": role,
        "shots": [
            {
                "x": s.get("x"), "y": s.get("y"), "type": s.get("shot_type"), "result": s.get("result"),
                "strength": s.get("strength"), "xg": s.get("xg"), "date": s.get("game_date"),
                # A goalie's opponent is the shooting team.
                "opponent": s.get("team_abbrev" if role == "goalie" else "opponent_abbrev"),
                "rebound": s.get("rebound"), "rush": s.get("rush"), "period": s.get("period"),
                "empty_net": s.get("empty_net"),
            }
            for s in shots
        ],
        "density": density,
        "player_hours": round(toi / 3600, 2) if toi else None,
    }
